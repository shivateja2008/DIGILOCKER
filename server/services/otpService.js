const nodemailer = require('nodemailer');
const { OtpStore } = require('../db');

const DEV_MODE_OTP = process.env.DEV_MODE_OTP === 'true' || process.env.NODE_ENV !== 'production';

let transporter = null;
if (process.env.SMTP_USER && process.env.SMTP_PASS) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.ethereal.email',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_PORT === '465',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

function generateOtpCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

async function sendOtp({ target, type, metadata }) {
  const normalizedTarget = target.trim().toLowerCase();
  const isEmail = normalizedTarget.includes('@');

  // Cooldown check (30 seconds)
  const existing = await OtpStore.findOne({ target: normalizedTarget, type });
  const now = Date.now();
  if (existing && existing.lastSentAt && now - existing.lastSentAt < 30000) {
    const waitSeconds = Math.ceil((30000 - (now - existing.lastSentAt)) / 1000);
    const error = new Error(`Please wait ${waitSeconds} seconds before requesting a new OTP.`);
    error.status = 429;
    throw error;
  }

  const code = generateOtpCode();
  const expiresAt = now + 10 * 60 * 1000; // 10 minutes

  if (existing) {
    const updatePayload = {
      code,
      attempts: 0,
      expiresAt,
      lastSentAt: now
    };
    if (metadata !== undefined) {
      updatePayload.metadata = metadata;
    }
    await OtpStore.findByIdAndUpdate(existing._id, updatePayload);
  } else {
    await OtpStore.create({
      target: normalizedTarget,
      type,
      code,
      attempts: 0,
      expiresAt,
      lastSentAt: now,
      metadata: metadata || {}
    });
  }

  // Print OTP to server console in dev mode
  console.log('====================================================');
  console.log(`🔑 [OTP DISPATCH] (${type.toUpperCase()})`);
  console.log(`🎯 Recipient : ${normalizedTarget} (${isEmail ? 'Email' : 'Phone'})`);
  console.log(`⚡ OTP CODE  : ${code}`);
  console.log(`⏱️  Expires   : 10 minutes (Attempts: 0/5)`);
  console.log('====================================================');

  // Attempt real email dispatch if SMTP configured
  if (isEmail && transporter) {
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM || '"Student Digital Locker" <no-reply@studentlocker.edu>',
        to: normalizedTarget,
        subject: `Your Verification Code: ${code} - Student Digital Locker`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 500px; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
            <h2 style="color: #2f6bff; margin-top: 0;">Student Digital Locker</h2>
            <p>Your one-time verification code is:</p>
            <div style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #0a1124; background: #f3f6ff; padding: 16px; border-radius: 6px; text-align: center; margin: 20px 0;">
              ${code}
            </div>
            <p style="color: #64748b; font-size: 13px;">This OTP is valid for 10 minutes. Do not share this code with anyone.</p>
          </div>
        `
      });
    } catch (mailErr) {
      console.warn('[OTP] Nodemailer send error (logged to console):', mailErr.message);
    }
  }

  // Attempt real SMS dispatch if Twilio configured
  if (!isEmail && process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    try {
      const twilio = require('twilio')(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
      await twilio.messages.create({
        body: `Your Student Digital Locker OTP is ${code}. Valid for 10 minutes.`,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: normalizedTarget
      });
    } catch (smsErr) {
      console.warn('[OTP] Twilio send error (logged to console):', smsErr.message);
    }
  }

  return {
    success: true,
    expiresAt,
    target: normalizedTarget,
    // Provide OTP in response when DEV_MODE_OTP is active so beginner testers can fill it in 1-click
    devOtp: DEV_MODE_OTP ? code : undefined
  };
}

async function verifyOtp({ target, type, code }) {
  const normalizedTarget = target.trim().toLowerCase();
  const record = await OtpStore.findOne({ target: normalizedTarget, type });

  if (!record) {
    const error = new Error('No OTP requested or it has expired. Please request a new OTP.');
    error.status = 400;
    throw error;
  }

  if (Date.now() > record.expiresAt) {
    await OtpStore.findByIdAndDelete(record._id);
    const error = new Error('OTP has expired. Please request a new code.');
    error.status = 400;
    throw error;
  }

  if (record.attempts >= 5) {
    await OtpStore.findByIdAndDelete(record._id);
    const error = new Error('Maximum OTP verification attempts exceeded. Please request a new OTP.');
    error.status = 429;
    throw error;
  }

  if (record.code !== code.trim()) {
    const attempts = record.attempts + 1;
    await OtpStore.findByIdAndUpdate(record._id, { attempts });
    const remaining = 5 - attempts;
    const error = new Error(`Invalid OTP code. ${remaining} attempt(s) remaining.`);
    error.status = 400;
    throw error;
  }

  // OTP verified successfully - consume it
  await OtpStore.findByIdAndDelete(record._id);
  return { verified: true, metadata: record.metadata || {} };
}

module.exports = {
  sendOtp,
  verifyOtp
};
