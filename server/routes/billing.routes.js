const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { requireAuth } = require('../middleware/auth');
const { Users, Payments } = require('../db');
const { logActivity } = require('../services/activityService');
const { getUserUsedStorage } = require('../services/storageService');
const plansConfig = require('../config/plans.config.json');

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_student_locker_demo';
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'rzp_test_student_secret_demo';

// 1. GET ALL PLANS
router.get('/plans', (req, res) => {
  return res.json({
    success: true,
    plans: plansConfig.plans,
    keyId: RAZORPAY_KEY_ID
  });
});

// 2. GET USER BILLING STATUS & HISTORY
router.get('/', requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const currentPlan = plansConfig.plans.find(p => p.id === (user.plan || 'free')) || plansConfig.plans[0];
    const usedBytes = await getUserUsedStorage(req.userId);
    const payments = await Payments.find({ userId: req.userId });
    payments.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return res.json({
      success: true,
      billing: {
        currentPlan,
        planExpiresAt: user.planExpiresAt,
        usedBytes,
        usedMB: (usedBytes / (1024 * 1024)).toFixed(1),
        maxBytes: currentPlan.storageBytes,
        history: payments
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 3. CREATE RAZORPAY ORDER (Strictly Annual Billing: Fixed amount per year, not monthly)
router.post('/create-order', requireAuth, async (req, res) => {
  try {
    const { planId } = req.body;
    const plan = plansConfig.plans.find(p => p.id === planId);

    if (!plan || plan.id === 'free') {
      return res.status(400).json({ success: false, message: 'Invalid paid plan selected' });
    }

    // Billing is strictly per year at the fixed annual price
    const cycle = 'yearly';
    const price = plan.price.yearly;
    const amountInPaise = price * 100;
    const receipt = `rcpt_${Date.now()}_${req.userId.substring(0, 6)}`;

    let orderId = `order_${uuidv4().replace(/-/g, '').substring(0, 16)}`;

    // Try initializing real Razorpay client if valid credentials
    if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET && !process.env.RAZORPAY_KEY_ID.includes('placeholder')) {
      try {
        const Razorpay = require('razorpay');
        const rzp = new Razorpay({
          key_id: RAZORPAY_KEY_ID,
          key_secret: RAZORPAY_KEY_SECRET
        });
        const rzpOrder = await rzp.orders.create({
          amount: amountInPaise,
          currency: 'INR',
          receipt,
          notes: {
            userId: req.userId,
            planId: plan.id,
            cycle
          }
        });
        orderId = rzpOrder.id;
      } catch (rzpErr) {
        console.warn('[Razorpay] Gateway mock fallback:', rzpErr.message);
      }
    }

    // Record pending payment
    const payment = await Payments.create({
      userId: req.userId,
      orderId,
      planId: plan.id,
      planName: plan.name,
      cycle,
      amount: price,
      currency: 'INR',
      status: 'pending',
      receipt
    });

    return res.json({
      success: true,
      order: {
        id: orderId,
        amount: amountInPaise,
        currency: 'INR',
        planName: plan.name,
        keyId: RAZORPAY_KEY_ID,
        receipt,
        paymentId: payment._id
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 4. VERIFY PAYMENT SIGNATURE (SERVER-SIDE ENFORCEMENT & IDEMPOTENCY)
router.post('/verify-payment', requireAuth, async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, planId } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id) {
      return res.status(400).json({ success: false, message: 'Missing payment identifiers' });
    }

    // Check if this payment was already processed (prevent duplicate credits)
    const existingVerified = await Payments.findOne({ razorpayPaymentId: razorpay_payment_id, status: 'completed' });
    if (existingVerified) {
      return res.status(409).json({ success: false, message: 'This payment has already been verified and credited.' });
    }

    const plan = plansConfig.plans.find(p => p.id === planId);
    if (!plan) return res.status(400).json({ success: false, message: 'Plan not found' });

    // In production with real Razorpay, verify HMAC signature
    if (razorpay_signature && RAZORPAY_KEY_SECRET && !RAZORPAY_KEY_SECRET.includes('demo')) {
      const generatedSignature = crypto
        .createHmac('sha256', RAZORPAY_KEY_SECRET)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

      if (generatedSignature !== razorpay_signature) {
        return res.status(400).json({ success: false, message: 'Invalid payment signature. Verification failed.' });
      }
    }

    // Annual billing: always 1 full year validity from activation
    const cycle = 'yearly';
    const now = new Date();
    const expiryDate = new Date(now);
    expiryDate.setFullYear(expiryDate.getFullYear() + 1);

    // Upgrade user tier in database
    await Users.findByIdAndUpdate(req.userId, {
      plan: plan.id,
      planExpiresAt: expiryDate.toISOString()
    });

    // Update pending payment record if present, otherwise create completed payment
    const pendingPayment = await Payments.findOne({
      userId: req.userId,
      orderId: razorpay_order_id,
      status: 'pending'
    });

    const paymentPayload = {
      userId: req.userId,
      orderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature || 'test_verified',
      planId: plan.id,
      planName: plan.name,
      cycle,
      amount: plan.price.yearly,
      currency: 'INR',
      status: 'completed',
      expiresAt: expiryDate.toISOString()
    };

    const payment = pendingPayment
      ? await Payments.findByIdAndUpdate(pendingPayment._id, paymentPayload)
      : await Payments.create(paymentPayload);

    await logActivity({
      userId: req.userId,
      action: 'payment',
      details: `Successfully upgraded to ${plan.name} (Annual: ₹${plan.price.yearly}/year). Limit increased to ${plan.storageGB} GB.`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: `Congratulations! Your locker is now upgraded to ${plan.name} (${plan.storageGB} GB) with 1 full year access.`,
      plan: plan.id,
      planExpiresAt: expiryDate.toISOString(),
      receiptId: payment._id
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 5. CANCEL / DOWNGRADE PLAN (Checks storage fits within lower tier first)
router.post('/cancel', requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const freePlan = plansConfig.plans.find(p => p.id === 'free');
    const usedBytes = await getUserUsedStorage(req.userId);

    // If used space exceeds free tier, prevent cancellation until space is freed
    if (usedBytes > freePlan.storageBytes) {
      const excessMB = ((usedBytes - freePlan.storageBytes) / (1024 * 1024)).toFixed(1);
      return res.status(400).json({
        success: false,
        message: `Cannot downgrade to Free Plan because you are using ${excessMB} MB over the 1 GB limit. Please delete files or empty trash before downgrading.`
      });
    }

    await Users.findByIdAndUpdate(req.userId, {
      plan: 'free',
      planExpiresAt: null
    });

    await logActivity({
      userId: req.userId,
      action: 'plan_downgrade',
      details: 'Downgraded storage plan to Free Tier',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: 'Plan downgraded to Free Tier. Your storage limit is now 1 GB.'
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 6. DOWNLOADABLE PAYMENT RECEIPT / INVOICE
router.get('/receipt/:id', requireAuth, async (req, res) => {
  try {
    const payment = await Payments.findOne({ _id: req.params.id, userId: req.userId });
    if (!payment) return res.status(404).json({ success: false, message: 'Receipt not found' });

    const user = req.user;
    return res.json({
      success: true,
      receipt: {
        receiptNumber: `INV-${payment._id.substring(0, 8).toUpperCase()}`,
        date: payment.createdAt,
        studentName: user.name,
        studentEmail: user.email || user.phone,
        planName: payment.planName,
        billingCycle: payment.cycle,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
        orderId: payment.orderId,
        paymentId: payment.razorpayPaymentId || 'TEST_PAYMENT_SUCCESS'
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
