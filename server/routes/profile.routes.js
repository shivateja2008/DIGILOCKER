const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { requireAuth } = require('../middleware/auth');
const { Users, Categories, Documents, Shares, PersonalInfo, Payments, ActivityLogs, UploadChunks } = require('../db');
const { sendOtp, verifyOtp } = require('../services/otpService');
const { logActivity } = require('../services/activityService');
const { deleteFile } = require('../services/storageService');

// GET Profile
router.get('/profile', requireAuth, async (req, res) => {
  try {
    const user = await Users.findById(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const safeUser = { ...user };
    delete safeUser.password;
    delete safeUser.vaultPasswordHash;
    safeUser.hasVaultSetup = !!user.vaultPasswordHash;

    return res.json({ success: true, user: safeUser });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// UPDATE Profile (Name, Avatar, Academic Profile)
router.put('/profile', requireAuth, async (req, res) => {
  try {
    const { name, avatar, academicProfile } = req.body;
    const updates = {};

    if (name && name.trim()) updates.name = name.trim();
    if (avatar !== undefined) updates.avatar = avatar;
    if (academicProfile && typeof academicProfile === 'object') {
      const current = req.user.academicProfile || {};
      updates.academicProfile = {
        ...current,
        percentage: Number(academicProfile.percentage) || 0,
        backlogs: Number(academicProfile.backlogs) || 0,
        graduationYear: Number(academicProfile.graduationYear) || new Date().getFullYear(),
        degree: academicProfile.degree || 'B.Tech'
      };
    }

    const updatedUser = await Users.findByIdAndUpdate(req.userId, updates);
    const safeUser = { ...updatedUser };
    delete safeUser.password;
    delete safeUser.vaultPasswordHash;
    safeUser.hasVaultSetup = !!updatedUser.vaultPasswordHash;

    await logActivity({
      userId: req.userId,
      action: 'profile_update',
      details: 'Updated profile information',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({ success: true, message: 'Profile updated successfully', user: safeUser });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// INITIATE CONTACT CHANGE (Email or Phone) - Send OTP to NEW contact
router.post('/profile/contact-otp', requireAuth, async (req, res) => {
  try {
    const { newContact, type } = req.body;
    if (!newContact || !newContact.trim()) {
      return res.status(400).json({ success: false, message: 'New email or phone is required' });
    }

    const cleaned = newContact.trim().toLowerCase();
    const isEmail = type === 'email' || cleaned.includes('@');

    // Duplicate check
    if (isEmail) {
      const existing = await Users.findOne({ email: cleaned });
      if (existing) {
        return res.status(400).json({ success: false, message: 'This email is already in use by another student account' });
      }
    } else {
      const existing = await Users.findOne({ phone: cleaned });
      if (existing) {
        return res.status(400).json({ success: false, message: 'This phone number is already registered' });
      }
    }

    const otpResult = await sendOtp({
      target: cleaned,
      type: 'contact_change',
      metadata: { userId: req.userId, type: isEmail ? 'email' : 'phone' }
    });

    return res.json({
      success: true,
      message: `Verification code sent to ${cleaned}`,
      target: cleaned,
      devOtp: otpResult.devOtp,
      expiresAt: otpResult.expiresAt
    });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

// VERIFY CONTACT CHANGE
router.post('/profile/contact-verify', requireAuth, async (req, res) => {
  try {
    const { target, code } = req.body;
    if (!target || !code) {
      return res.status(400).json({ success: false, message: 'Target contact and code are required' });
    }

    const normalizedTarget = target.trim().toLowerCase();
    const { verified, metadata } = await verifyOtp({
      target: normalizedTarget,
      type: 'contact_change',
      code
    });

    if (!verified || metadata.userId !== req.userId) {
      return res.status(400).json({ success: false, message: 'Invalid or expired verification code' });
    }

    const updateField = metadata.type === 'email' ? { email: normalizedTarget } : { phone: normalizedTarget };
    const updatedUser = await Users.findByIdAndUpdate(req.userId, updateField);

    await logActivity({
      userId: req.userId,
      action: 'profile_contact_update',
      details: `Updated ${metadata.type} to ${normalizedTarget}`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    const safeUser = { ...updatedUser };
    delete safeUser.password;
    delete safeUser.vaultPasswordHash;
    safeUser.hasVaultSetup = !!updatedUser.vaultPasswordHash;

    return res.json({ success: true, message: `${metadata.type === 'email' ? 'Email' : 'Phone'} updated successfully!`, user: safeUser });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

// UPDATE Settings (Theme, Language, Vault Timer, Notifications)
router.post('/profile/settings', requireAuth, async (req, res) => {
  try {
    const { theme, language, vaultAutoLockMinutes, expiryAlertNotifications } = req.body;
    const currentSettings = req.user.settings || {};

    const updatedSettings = {
      ...currentSettings,
      theme: theme || currentSettings.theme || 'system',
      language: language || currentSettings.language || 'en',
      vaultAutoLockMinutes: Number(vaultAutoLockMinutes) || currentSettings.vaultAutoLockMinutes || 10,
      expiryAlertNotifications: expiryAlertNotifications !== undefined ? !!expiryAlertNotifications : currentSettings.expiryAlertNotifications
    };

    const updatedUser = await Users.findByIdAndUpdate(req.userId, { settings: updatedSettings });

    const safeUser = { ...updatedUser };
    delete safeUser.password;
    delete safeUser.vaultPasswordHash;
    safeUser.hasVaultSetup = !!updatedUser.vaultPasswordHash;

    return res.json({ success: true, message: 'Settings saved', settings: updatedSettings, user: safeUser });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// LOGOUT ALL DEVICES
router.post('/logout-all', requireAuth, async (req, res) => {
  try {
    await Users.findByIdAndUpdate(req.userId, {
      tokenVersion: (req.user.tokenVersion || 0) + 1
    });

    await logActivity({
      userId: req.userId,
      action: 'logout_all',
      details: 'Logged out of all active sessions',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({ success: true, message: 'All active sessions invalidated. Please log in again.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE ACCOUNT (Requires Password + OTP confirmation)
router.post('/account/delete-request-otp', requireAuth, async (req, res) => {
  try {
    const target = req.user.email || req.user.phone;
    const otpResult = await sendOtp({
      target,
      type: 'account_delete',
      metadata: { userId: req.userId }
    });

    return res.json({
      success: true,
      message: `Account deletion confirmation OTP sent to ${target}`,
      target,
      devOtp: otpResult.devOtp,
      expiresAt: otpResult.expiresAt
    });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

router.delete('/account', requireAuth, async (req, res) => {
  try {
    const { password, otpCode } = req.body;
    if (!password || !otpCode) {
      return res.status(400).json({ success: false, message: 'Account password and confirmation OTP are required to delete your account' });
    }

    const user = await Users.findById(req.userId);
    if (!user.password) {
      return res.status(400).json({
        success: false,
        message: 'No account password is set on this Google-linked account. Set one via Forgot Password before deleting.'
      });
    }
    const passwordValid = await bcrypt.compare(password, user.password);
    if (!passwordValid) {
      return res.status(401).json({ success: false, message: 'Incorrect account password' });
    }

    const target = user.email || user.phone;
    const { verified } = await verifyOtp({
      target,
      type: 'account_delete',
      code: otpCode
    });

    if (!verified) {
      return res.status(400).json({ success: false, message: 'Invalid confirmation OTP' });
    }

    // Clean up all physical files from disk
    const userDocs = await Documents.find({ userId: req.userId });
    for (const doc of userDocs) {
      if (doc.storedFilename) {
        await deleteFile(doc.storedFilename);
      }
    }

    // Wipe all records for this user
    await Documents.deleteMany({ userId: req.userId });
    await Categories.deleteMany({ userId: req.userId });
    await Shares.deleteMany({ userId: req.userId });
    await PersonalInfo.deleteMany({ userId: req.userId });
    await Payments.deleteMany({ userId: req.userId });
    await ActivityLogs.deleteMany({ userId: req.userId });
    await UploadChunks.deleteMany({ userId: req.userId });
    await Users.findByIdAndDelete(req.userId);

    return res.json({
      success: true,
      message: 'Your account and all associated documents have been permanently deleted.'
    });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

module.exports = router;
