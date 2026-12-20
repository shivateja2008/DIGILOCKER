const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { Users, seedDefaultCategoriesForUser } = require('../db');
const { sendOtp, verifyOtp } = require('../services/otpService');
const { logActivity } = require('../services/activityService');
const { JWT_SECRET } = require('../middleware/auth');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { success: false, message: 'Too many requests. Please try again after 15 minutes.' }
});

const otpLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 15,
  message: { success: false, message: 'Too many OTP requests. Please wait a few minutes.' }
});

// Helper to normalize phone numbers
function formatPhone(phone) {
  let cleaned = phone.replace(/[^0-9+]/g, '');
  if (cleaned.startsWith('0')) cleaned = cleaned.substring(1);
  if (!cleaned.startsWith('+')) {
    if (cleaned.length === 10) cleaned = `+91${cleaned}`;
    else cleaned = `+${cleaned}`;
  }
  return cleaned;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
  const formatted = formatPhone(phone);
  return /^\+[1-9]\d{9,14}$/.test(formatted);
}

// 1. SIGNUP - Step 1: Validate info and dispatch OTP to Email (Mobile is optional, no phone OTP)
router.post('/signup', authLimiter, async (req, res) => {
  try {
    const { name, email, identifier, password, phone } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Name is required' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const emailTarget = (email || identifier || '').trim().toLowerCase();
    if (!emailTarget || !isValidEmail(emailTarget)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }

    const existingEmail = await Users.findOne({ email: emailTarget });
    if (existingEmail) {
      return res.status(400).json({ success: false, message: 'An account with this email already exists' });
    }

    // Optional phone number validation
    let formattedPhone = null;
    if (phone && phone.trim()) {
      const cleanPhone = phone.trim();
      if (!isValidPhone(cleanPhone)) {
        return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit mobile number, or leave it blank' });
      }
      formattedPhone = formatPhone(cleanPhone);
      const existingPhone = await Users.findOne({ phone: formattedPhone });
      if (existingPhone) {
        return res.status(400).json({ success: false, message: 'An account with this phone number already exists' });
      }
    }

    // Send OTP strictly to Email (Mobile OTP removed as requested)
    const otpResult = await sendOtp({
      target: emailTarget,
      type: 'signup',
      metadata: {
        name: name.trim(),
        password,
        phone: formattedPhone
      }
    });

    return res.json({
      success: true,
      message: `Verification OTP sent to ${emailTarget}`,
      target: emailTarget,
      devOtp: otpResult.devOtp,
      expiresAt: otpResult.expiresAt
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      success: false,
      message: err.message || 'Error initiating signup'
    });
  }
});

// 2. VERIFY OTP & COMPLETE SIGNUP
router.post('/verify-otp', authLimiter, async (req, res) => {
  try {
    const { target, code } = req.body;
    if (!target || !code) {
      return res.status(400).json({ success: false, message: 'Target email and OTP code are required' });
    }

    const { verified, metadata } = await verifyOtp({
      target: target.trim().toLowerCase(),
      type: 'signup',
      code
    });

    if (!verified) {
      return res.status(400).json({ success: false, message: 'OTP verification failed' });
    }

    if (!metadata || !metadata.password || !metadata.name) {
      return res.status(400).json({ success: false, message: 'Signup session expired. Please submit the signup form again.' });
    }

    const isEmail = target.includes('@');
    const normalizedEmail = isEmail ? target.trim().toLowerCase() : null;

    if (normalizedEmail) {
      const existingEmail = await Users.findOne({ email: normalizedEmail });
      if (existingEmail) {
        return res.status(400).json({ success: false, message: 'An account with this email already exists' });
      }
    }
    if (metadata.phone) {
      const existingPhone = await Users.findOne({ phone: metadata.phone });
      if (existingPhone) {
        return res.status(400).json({ success: false, message: 'An account with this phone number already exists' });
      }
    }

    const hashedPassword = await bcrypt.hash(metadata.password, 10);

    const newUser = await Users.create({
      name: metadata.name,
      email: normalizedEmail,
      phone: metadata.phone || null,
      password: hashedPassword,
      avatar: '',
      plan: 'free',
      planExpiresAt: null,
      vaultPasswordHash: null,
      vaultFailedAttempts: 0,
      vaultLockedUntil: null,
      settings: {
        theme: 'system',
        language: 'en',
        vaultAutoLockMinutes: 10,
        expiryAlertNotifications: true
      },
      academicProfile: {
        percentage: 0,
        backlogs: 0,
        graduationYear: new Date().getFullYear(),
        degree: 'B.Tech'
      },
      lastLoginAt: new Date().toISOString()
    });

    // Seed default categories
    await seedDefaultCategoriesForUser(newUser._id);

    // Generate JWT
    const token = jwt.sign(
      { userId: newUser._id, email: newUser.email, phone: newUser.phone, tokenVersion: newUser.tokenVersion || 0 },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    await logActivity({
      userId: newUser._id,
      action: 'signup',
      details: `Account created successfully via ${isEmail ? 'email' : 'phone'} verification`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    // Remove password before sending user object
    const userSafe = { ...newUser };
    delete userSafe.password;
    delete userSafe.vaultPasswordHash;
    userSafe.hasVaultSetup = !!newUser.vaultPasswordHash;

    return res.status(201).json({
      success: true,
      message: 'Account created successfully!',
      token,
      user: userSafe
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      success: false,
      message: err.message || 'Error completing registration'
    });
  }
});

// 3. RESEND OTP
router.post('/resend-otp', otpLimiter, async (req, res) => {
  try {
    const { target, type = 'signup' } = req.body;
    if (!target) {
      return res.status(400).json({ success: false, message: 'Target is required' });
    }

    const otpResult = await sendOtp({
      target: target.trim().toLowerCase(),
      type
    });

    return res.json({
      success: true,
      message: `New OTP sent to ${target}`,
      devOtp: otpResult.devOtp,
      expiresAt: otpResult.expiresAt
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      success: false,
      message: err.message || 'Error resending OTP'
    });
  }
});

// 4. LOGIN WITH PASSWORD (Email or Phone)
router.post('/login', authLimiter, async (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ success: false, message: 'Please provide your email/phone and password' });
    }

    const cleaned = identifier.trim().toLowerCase();
    const formattedPhone = formatPhone(cleaned);

    let user = await Users.findOne({ email: cleaned });
    if (!user) {
      user = await Users.findOne({ phone: formattedPhone });
    }
    if (!user) {
      user = await Users.findOne({ phone: cleaned });
    }

    if (!user) {
      return res.status(401).json({ success: false, message: 'No account found with this email or phone number' });
    }

    if (!user.password) {
      return res.status(401).json({
        success: false,
        message: 'This account uses Google Sign-In or OTP login. Please log in with Google or OTP, or use Forgot Password to set a password.'
      });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ success: false, message: 'Incorrect password' });
    }

    // Update last login
    await Users.findByIdAndUpdate(user._id, { lastLoginAt: new Date().toISOString() });

    const token = jwt.sign(
      { userId: user._id, email: user.email, phone: user.phone, tokenVersion: user.tokenVersion || 0 },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    await logActivity({
      userId: user._id,
      action: 'login',
      details: 'Logged in with password',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    const userSafe = { ...user };
    delete userSafe.password;
    delete userSafe.vaultPasswordHash;
    userSafe.hasVaultSetup = !!user.vaultPasswordHash;

    return res.json({
      success: true,
      message: 'Logged in successfully',
      token,
      user: userSafe
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Login failed' });
  }
});

// 5. LOGIN WITH OTP - Request OTP
router.post('/login-otp', otpLimiter, async (req, res) => {
  try {
    const { identifier } = req.body;
    if (!identifier) {
      return res.status(400).json({ success: false, message: 'Email or phone number is required' });
    }

    const cleaned = identifier.trim().toLowerCase();
    const formattedPhone = formatPhone(cleaned);

    let user = await Users.findOne({ email: cleaned });
    if (!user) user = await Users.findOne({ phone: formattedPhone });
    if (!user) user = await Users.findOne({ phone: cleaned });

    if (!user) {
      return res.status(404).json({ success: false, message: 'No registered student account found with this identifier' });
    }

    const target = user.email || user.phone;
    const otpResult = await sendOtp({
      target,
      type: 'login',
      metadata: { userId: user._id }
    });

    return res.json({
      success: true,
      message: `Login OTP sent to ${target}`,
      target,
      devOtp: otpResult.devOtp,
      expiresAt: otpResult.expiresAt
    });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message || 'Error sending login OTP' });
  }
});

// 6. LOGIN WITH OTP - Verify and generate token
router.post('/login-otp/verify', authLimiter, async (req, res) => {
  try {
    const { target, code } = req.body;
    if (!target || !code) {
      return res.status(400).json({ success: false, message: 'Target and OTP code are required' });
    }

    const normalizedTarget = target.trim().toLowerCase();
    const { verified } = await verifyOtp({
      target: normalizedTarget,
      type: 'login',
      code
    });

    if (!verified) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }

    let user = await Users.findOne({ email: normalizedTarget });
    if (!user) user = await Users.findOne({ phone: normalizedTarget });
    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }

    await Users.findByIdAndUpdate(user._id, { lastLoginAt: new Date().toISOString() });

    const token = jwt.sign(
      { userId: user._id, email: user.email, phone: user.phone, tokenVersion: user.tokenVersion || 0 },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    await logActivity({
      userId: user._id,
      action: 'login',
      details: 'Logged in via OTP verification',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    const userSafe = { ...user };
    delete userSafe.password;
    delete userSafe.vaultPasswordHash;
    userSafe.hasVaultSetup = !!user.vaultPasswordHash;

    return res.json({
      success: true,
      message: 'Logged in successfully',
      token,
      user: userSafe
    });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message || 'OTP verification failed' });
  }
});

// 7. FORGOT PASSWORD - Request OTP
router.post('/forgot-password', otpLimiter, async (req, res) => {
  try {
    const { identifier } = req.body;
    if (!identifier) {
      return res.status(400).json({ success: false, message: 'Please enter your registered email or phone' });
    }

    const cleaned = identifier.trim().toLowerCase();
    const formattedPhone = formatPhone(cleaned);

    let user = await Users.findOne({ email: cleaned });
    if (!user) user = await Users.findOne({ phone: formattedPhone });
    if (!user) user = await Users.findOne({ phone: cleaned });

    if (!user) {
      return res.status(404).json({ success: false, message: 'No registered student account found with this identifier' });
    }

    const target = user.email || user.phone;
    const otpResult = await sendOtp({
      target,
      type: 'forgot_password',
      metadata: { userId: user._id }
    });

    return res.json({
      success: true,
      message: `Password reset OTP sent to ${target}`,
      target,
      devOtp: otpResult.devOtp,
      expiresAt: otpResult.expiresAt
    });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message || 'Error processing request' });
  }
});

// 8. RESET PASSWORD - Verify OTP & Set New Password
router.post('/reset-password', authLimiter, async (req, res) => {
  try {
    const { target, code, newPassword } = req.body;
    if (!target || !code || !newPassword) {
      return res.status(400).json({ success: false, message: 'Target, code, and new password are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
    }

    const normalizedTarget = target.trim().toLowerCase();
    const { verified } = await verifyOtp({
      target: normalizedTarget,
      type: 'forgot_password',
      code
    });

    if (!verified) {
      return res.status(400).json({ success: false, message: 'OTP verification failed' });
    }

    let user = await Users.findOne({ email: normalizedTarget });
    if (!user) user = await Users.findOne({ phone: normalizedTarget });
    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await Users.findByIdAndUpdate(user._id, {
      password: hashedPassword,
      passwordLastChangedAt: new Date().toISOString(),
      tokenVersion: (user.tokenVersion || 0) + 1
    });

    await logActivity({
      userId: user._id,
      action: 'password_change',
      details: 'Account password reset via OTP verification',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: 'Password reset successfully. You can now log in with your new password.'
    });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message || 'Error resetting password' });
  }
});

// 9. GOOGLE AUTH (via Supabase) - Sync/Login or Register User
router.post('/google-auth', authLimiter, async (req, res) => {
  try {
    const { email, name, avatar, supabaseId } = req.body;
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'A valid email is required from Google authentication' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    let user = await Users.findOne({ email: normalizedEmail });

    if (!user && supabaseId) {
      user = await Users.findOne({ supabaseId });
    }

    let isNewUser = false;
    if (!user) {
      isNewUser = true;
      user = await Users.create({
        name: name ? name.trim() : normalizedEmail.split('@')[0],
        email: normalizedEmail,
        phone: null,
        password: null,
        supabaseId: supabaseId || null,
        avatar: avatar || '',
        plan: 'free',
        planExpiresAt: null,
        vaultPasswordHash: null,
        vaultFailedAttempts: 0,
        vaultLockedUntil: null,
        settings: {
          theme: 'system',
          language: 'en',
          vaultAutoLockMinutes: 10,
          expiryAlertNotifications: true
        },
        academicProfile: {
          percentage: 0,
          backlogs: 0,
          graduationYear: new Date().getFullYear(),
          degree: 'B.Tech'
        },
        lastLoginAt: new Date().toISOString()
      });

      // Seed default categories for new user
      await seedDefaultCategoriesForUser(user._id);

      await logActivity({
        userId: user._id,
        action: 'signup',
        details: 'Account created via Google OAuth (Supabase)',
        ip: req.ip,
        userAgent: req.headers['user-agent']
      });
    } else {
      const updates = { lastLoginAt: new Date().toISOString() };
      if (!user.supabaseId && supabaseId) updates.supabaseId = supabaseId;
      if (!user.avatar && avatar) updates.avatar = avatar;
      user = await Users.findByIdAndUpdate(user._id, updates);

      await logActivity({
        userId: user._id,
        action: 'login',
        details: 'Logged in via Google OAuth (Supabase)',
        ip: req.ip,
        userAgent: req.headers['user-agent']
      });
    }

    const token = jwt.sign(
      { userId: user._id, email: user.email, phone: user.phone, tokenVersion: user.tokenVersion || 0 },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    const userSafe = { ...user };
    delete userSafe.password;
    delete userSafe.vaultPasswordHash;
    userSafe.hasVaultSetup = !!user.vaultPasswordHash;

    return res.json({
      success: true,
      message: isNewUser ? 'Account registered successfully with Google' : 'Logged in successfully with Google',
      token,
      user: userSafe
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Google authentication failed' });
  }
});

module.exports = router;
