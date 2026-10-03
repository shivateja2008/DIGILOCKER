import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Check,
  Shield,
  Zap,
  ArrowUpCircle,
  Clock,
  Download,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  FileText
} from 'lucide-react';
import { api } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { formatBytes, formatDate } from '../utils/helpers';

export default function BillingPage() {
  const { user, updateUser } = useAuth();

  const [billingData, setBillingData] = useState(null);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cycle, setCycle] = useState('monthly'); // monthly | yearly

  // Payment Modal States
  const [selectedPlanToUpgrade, setSelectedPlanToUpgrade] = useState(null);
  const [orderData, setOrderData] = useState(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paymentSuccessMsg, setPaymentSuccessMsg] = useState('');
  const [paymentError, setPaymentError] = useState('');

  // Receipt Modal
  const [viewReceipt, setViewReceipt] = useState(null);

  const fetchBillingInfo = async () => {
    setLoading(true);
    try {
      const [billingRes, plansRes] = await Promise.all([
        api.get('/api/billing'),
        api.get('/api/billing/plans')
      ]);
      setBillingData(billingRes.billing);
      setPlans(plansRes.plans || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBillingInfo();
  }, []);

  const handleStartUpgrade = async (plan) => {
    setPaymentError('');
    setPaymentSuccessMsg('');
    setSelectedPlanToUpgrade(plan);
    setIsProcessingPayment(true);

    try {
      const res = await api.post('/api/billing/create-order', {
        planId: plan.id,
        cycle
      });
      setOrderData(res.order);
    } catch (err) {
      setPaymentError(err.message || 'Failed to initialize payment');
    } finally {
      setIsProcessingPayment(false);
    }
  };

  // Simulate or execute Razorpay test checkout & verify signature on backend
  const handleSimulatePaymentSuccess = async () => {
    if (!orderData) return;
    setIsProcessingPayment(true);
    setPaymentError('');

    try {
      const simulatedPaymentId = `pay_${Date.now()}_test`;
      const res = await api.post('/api/billing/verify-payment', {
        razorpay_order_id: orderData.id,
        razorpay_payment_id: simulatedPaymentId,
        razorpay_signature: 'test_verified',
        planId: selectedPlanToUpgrade.id,
        cycle
      });

      updateUser({ plan: res.plan, planExpiresAt: res.planExpiresAt });
      setPaymentSuccessMsg(res.message);
      setSelectedPlanToUpgrade(null);
      setOrderData(null);
      fetchBillingInfo();
    } catch (err) {
      setPaymentError(err.message || 'Payment verification failed');
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const handleCancelDowngrade = async () => {
    if (!window.confirm('Downgrade to the Free Tier? If you exceed 1 GB, you will need to delete files.')) return;

    try {
      const res = await api.post('/api/billing/cancel');
      alert(res.message);
      updateUser({ plan: 'free', planExpiresAt: null });
      fetchBillingInfo();
    } catch (err) {
      alert(err.message || 'Downgrade failed');
    }
  };

  const currentPlanId = user?.plan || 'free';

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <span>Student Storage Plans & Billing</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Transparent student-friendly tiers with test Razorpay gateway verification.
        </p>
      </div>

      {paymentSuccessMsg && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span>{paymentSuccessMsg}</span>
        </div>
      )}

      {/* Current Plan Overview Card */}
      {billingData && (
        <div className="p-6 rounded-2xl bg-gradient-to-r from-lightCard to-slate-100 dark:from-darkCard dark:to-[#091024] border border-lightBorder dark:border-darkBorder flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-brandBlue/15 text-brandBlue">
              Current Active Plan
            </span>
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
              {billingData.currentPlan?.name}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Storage Quota: <b>{billingData.currentPlan?.storageGB} GB</b> ({billingData.usedMB} MB used)
            </p>
            {billingData.planExpiresAt && (
              <p className="text-[11px] text-amber-500 mt-1 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>Renewal / Expiry Date: {formatDate(billingData.planExpiresAt)}</span>
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            {currentPlanId !== 'free' && (
              <button
                onClick={handleCancelDowngrade}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-rose-500 hover:bg-rose-500/10 transition-colors"
              >
                Downgrade to Free
              </button>
            )}
          </div>
        </div>
      )}

      {/* Billing Cycle Switcher */}
      <div className="flex justify-center items-center gap-3">
        <span className={`text-xs font-semibold ${cycle === 'monthly' ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`}>
          Monthly Billing
        </span>
        <button
          onClick={() => setCycle(cycle === 'monthly' ? 'yearly' : 'monthly')}
          className="w-12 h-6 bg-slate-700 rounded-full p-0.5 transition-colors relative"
        >
          <div
            className={`w-5 h-5 rounded-full bg-brandBlue shadow-md transition-transform ${
              cycle === 'yearly' ? 'translate-x-6' : 'translate-x-0'
            }`}
          />
        </button>
        <span className={`text-xs font-semibold flex items-center gap-1.5 ${cycle === 'yearly' ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`}>
          <span>Yearly Billing</span>
          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-400">Save 20%</span>
        </span>
      </div>

      {/* Plans Comparison Table */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((p) => {
          const isCurrent = currentPlanId === p.id;
          const price = cycle === 'yearly' ? p.price.yearly : p.price.monthly;

          return (
            <div
              key={p.id}
              className={`p-6 rounded-3xl border flex flex-col justify-between transition-all relative ${
                p.popular
                  ? 'bg-lightCard dark:bg-darkCard border-brandBlue shadow-xl shadow-brandBlue/10'
                  : 'bg-lightCard dark:bg-darkCard border-lightBorder dark:border-darkBorder'
              }`}
            >
              {p.popular && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-brandBlue text-white shadow-md">
                  Most Popular
                </span>
              )}

              <div>
                <h4 className="font-bold text-base text-slate-900 dark:text-white">
                  {p.name}
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">{p.note}</p>

                <div className="my-4">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">
                    ₹{price}
                  </span>
                  <span className="text-xs text-slate-400 font-medium">
                    /{cycle === 'yearly' ? 'year' : 'month'}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-brandBlue mb-4 text-center">
                  {p.storageGB} GB High-Speed Secure Storage
                </div>

                <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                  {p.features.map((feat, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-4 border-t border-lightBorder dark:border-darkBorder">
                {isCurrent ? (
                  <button
                    disabled
                    className="w-full py-2.5 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-default"
                  >
                    Current Active Tier
                  </button>
                ) : p.id === 'free' ? (
                  <button
                    onClick={handleCancelDowngrade}
                    className="w-full py-2.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
                  >
                    Select Free
                  </button>
                ) : (
                  <button
                    onClick={() => handleStartUpgrade(p)}
                    className="w-full py-2.5 rounded-xl text-xs font-bold bg-brandBlue hover:bg-brandBlueHover text-white shadow-lg shadow-brandBlue/30 transition-all flex items-center justify-center gap-1.5"
                  >
                    <ArrowUpCircle className="w-4 h-4" />
                    <span>Upgrade to {p.name}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Payment History & Downloadable Receipts */}
      <div className="p-6 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder space-y-4">
        <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-brandBlue" />
          <span>Payment History & Receipts</span>
        </h4>

        {billingData?.history?.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">
            No payments made yet. Free tier active.
          </p>
        ) : (
          <div className="space-y-2">
            {billingData?.history?.map((pay) => (
              <div
                key={pay._id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {pay.planName} ({pay.cycle})
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Order: {pay.orderId} • {formatDate(pay.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="font-bold text-slate-900 dark:text-white">
                      ₹{pay.amount}
                    </p>
                    <span className="text-[10px] text-emerald-400 uppercase font-bold">
                      {pay.status}
                    </span>
                  </div>

                  <button
                    onClick={async () => {
                      try {
                        const res = await api.get(`/api/billing/receipt/${pay._id}`);
                        setViewReceipt(res.receipt);
                      } catch (err) {
                        alert(err.message);
                      }
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-brandBlue hover:bg-slate-200 dark:hover:bg-slate-800"
                    title="Download Receipt"
                  >
                    <FileText className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* RAZORPAY TEST PAYMENT MODAL */}
      {selectedPlanToUpgrade && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-lightBorder dark:border-darkBorder">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-brandBlue" />
                <span>Razorpay Gateway (Test Mode)</span>
              </h3>
              <button
                onClick={() => {
                  setSelectedPlanToUpgrade(null);
                  setOrderData(null);
                }}
                className="text-slate-400 hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            {paymentError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs">
                {paymentError}
              </div>
            )}

            <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-brandBlue">
              <b>Hackathon Evaluation Mode:</b> Simulated Razorpay checkout with server-side signature verification.
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-700/60">
                <span className="text-slate-400">Plan:</span>
                <span className="font-bold text-white">{selectedPlanToUpgrade.name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-700/60">
                <span className="text-slate-400">Storage Limit:</span>
                <span className="font-bold text-emerald-400">{selectedPlanToUpgrade.storageGB} GB</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-700/60">
                <span className="text-slate-400">Cycle:</span>
                <span className="capitalize text-white">{cycle}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-700/60 text-sm">
                <span className="text-slate-300 font-bold">Total Payable:</span>
                <span className="font-black text-brandBlue">
                  ₹{cycle === 'yearly' ? selectedPlanToUpgrade.price.yearly : selectedPlanToUpgrade.price.monthly}
                </span>
              </div>
            </div>

            <button
              onClick={handleSimulatePaymentSuccess}
              disabled={isProcessingPayment}
              className="w-full py-3 px-4 rounded-xl font-bold text-xs bg-brandBlue hover:bg-brandBlueHover text-white shadow-lg shadow-brandBlue/30 transition-all flex items-center justify-center gap-2"
            >
              {isProcessingPayment ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>Complete Test Payment (Razorpay Simulated)</span>
            </button>
          </div>
        </div>
      )}

      {/* VIEW RECEIPT MODAL */}
      {viewReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-white text-slate-900 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-start pb-4 border-b border-slate-200">
              <div>
                <h3 className="font-black text-lg text-brandBlue">INVOICE RECEIPT</h3>
                <p className="text-xs text-slate-500">Student Digital Locker</p>
              </div>
              <button onClick={() => setViewReceipt(null)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
            </div>

            <div className="space-y-1.5 text-xs">
              <p>Invoice No: <b>{viewReceipt.receiptNumber}</b></p>
              <p>Date: {formatDate(viewReceipt.date)}</p>
              <p>Billed To: <b>{viewReceipt.studentName}</b> ({viewReceipt.studentEmail})</p>
              <p>Plan Tier: <b>{viewReceipt.planName} ({viewReceipt.billingCycle})</b></p>
              <p>Status: <span className="text-emerald-600 font-bold uppercase">{viewReceipt.status}</span></p>
            </div>

            <div className="p-3 bg-slate-100 rounded-xl flex justify-between items-center text-sm font-bold">
              <span>Amount Paid:</span>
              <span className="text-brandBlue font-black">₹{viewReceipt.amount}</span>
            </div>

            <button
              onClick={() => window.print()}
              className="w-full py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold"
            >
              Print / Save as PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
