const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { requireAuth } = require('../middleware/auth');
const { VAULT_JWT_SECRET } = require('../middleware/vaultAuth');
const { Users, Documents, Shares } = require('../db');
const { logActivity } = require('../services/activityService');
const { sendOtp, verifyOtp } = require('../services/otpService');
const { reencryptStoredFile } = require('../services/storageService');

// 1. SETUP VAULT PASSWORD (First-time setup)
router.post('/setup', requireAuth, async (req, res) => {
  try {
    const { vaultPassword } = req.body;
    if (!vaultPassword || vaultPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Vault password must be at least 8 characters long.'
      });
    }

    const user = await Users.findById(req.userId);
    if (user.vaultPasswordHash) {
      return res.status(400).json({
        success: false,
        message: 'Vault password already exists. Use change or reset vault password.'
      });
    }

    const vaultHash = await bcrypt.hash(vaultPassword, 10);
    await Users.findByIdAndUpdate(req.userId, {
      vaultPasswordHash: vaultHash,
      vaultPasswordLastChangedAt: new Date().toISOString(),
      vaultFailedAttempts: 0,
      vaultLockedUntil: null
    });

    // Auto-unlock on initial setup
    const autoLockMinutes = user.settings?.vaultAutoLockMinutes || 10;
    const vaultToken = jwt.sign(
      { userId: req.userId, vaultPassword },
      VAULT_JWT_SECRET,
      { expiresIn: `${autoLockMinutes}m` }
    );

    await logActivity({
      userId: req.userId,
      action: 'vault_setup',
      details: 'Vault password created and vault unlocked',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: 'Vault password created successfully! Vault is now unlocked.',
      vaultToken,
      expiresInMinutes: autoLockMinutes
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 2. UNLOCK VAULT
router.post('/unlock', requireAuth, async (req, res) => {
  try {
    const { vaultPassword } = req.body;
    if (!vaultPassword) {
      return res.status(400).json({ success: false, message: 'Vault password is required' });
    }

    const user = await Users.findById(req.userId);
    if (!user.vaultPasswordHash) {
      return res.status(400).json({
        success: false,
        message: 'Vault password has not been set yet. Please set up your vault first.',
        requiresSetup: true
      });
    }

    // Check if vault is temporarily locked due to failed attempts
    const now = Date.now();
    if (user.vaultLockedUntil && new Date(user.vaultLockedUntil).getTime() > now) {
      const waitMinutes = Math.ceil((new Date(user.vaultLockedUntil).getTime() - now) / 60000);
      return res.status(423).json({
        success: false,
        message: `Vault is temporarily locked due to 5 consecutive failed attempts. Try again in ${waitMinutes} minutes.`,
        lockedUntil: user.vaultLockedUntil
      });
    }

    const match = await bcrypt.compare(vaultPassword, user.vaultPasswordHash);
    if (!match) {
      const failed = (user.vaultFailedAttempts || 0) + 1;
      let lockedUntil = null;

      if (failed >= 5) {
        lockedUntil = new Date(now + 15 * 60 * 1000).toISOString(); // 15 mins lock
        await logActivity({
          userId: req.userId,
          action: 'vault_fail',
          details: 'Vault locked for 15 minutes after 5 consecutive failed unlock attempts',
          ip: req.ip,
          userAgent: req.headers['user-agent']
        });
      } else {
        await logActivity({
          userId: req.userId,
          action: 'vault_fail',
          details: `Incorrect vault password attempt (${failed}/5)`,
          ip: req.ip,
          userAgent: req.headers['user-agent']
        });
      }

      await Users.findByIdAndUpdate(req.userId, {
        vaultFailedAttempts: failed >= 5 ? 0 : failed,
        vaultLockedUntil: lockedUntil
      });

      if (failed >= 5) {
        return res.status(423).json({
          success: false,
          message: 'Too many incorrect attempts! The vault has been locked for 15 minutes for your security.',
          lockedUntil
        });
      }

      return res.status(401).json({
        success: false,
        message: `Incorrect vault password. ${5 - failed} attempt(s) remaining before a 15-minute lock.`,
        attemptsRemaining: 5 - failed
      });
    }

    // Correct password - reset failed counters
    await Users.findByIdAndUpdate(req.userId, {
      vaultFailedAttempts: 0,
      vaultLockedUntil: null
    });

    const autoLockMinutes = user.settings?.vaultAutoLockMinutes || 10;
    const vaultToken = jwt.sign(
      { userId: req.userId, vaultPassword },
      VAULT_JWT_SECRET,
      { expiresIn: `${autoLockMinutes}m` }
    );

    await logActivity({
      userId: req.userId,
      action: 'vault_unlock',
      details: `Vault unlocked (valid for ${autoLockMinutes} minutes)`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: 'Vault unlocked successfully.',
      vaultToken,
      expiresInMinutes: autoLockMinutes
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 3. LOCK VAULT (Explicit lock)
router.post('/lock', requireAuth, async (req, res) => {
  try {
    await logActivity({
      userId: req.userId,
      action: 'vault_lock',
      details: 'Vault manually locked by user',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({ success: true, message: 'Vault is now locked.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 4. CHANGE VAULT PASSWORD
router.put('/password', requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Current and new vault passwords are required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, message: 'New vault password must be at least 8 characters' });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({ success: false, message: 'New vault password cannot be the same as current password' });
    }

    const user = await Users.findById(req.userId);
    if (!user.vaultPasswordHash) {
      return res.status(400).json({ success: false, message: 'Vault password has not been set yet' });
    }

    const match = await bcrypt.compare(currentPassword, user.vaultPasswordHash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Incorrect current vault password' });
    }

    // Re-encrypt all encrypted vault documents with the new vault password
    const encryptedDocs = await Documents.find({ userId: req.userId, isEncrypted: true });
    for (const doc of encryptedDocs) {
      if (doc.storedFilename) {
        await reencryptStoredFile(doc.storedFilename, {
          fromEncrypted: true,
          fromPassword: currentPassword,
          toEncrypted: true,
          toPassword: newPassword
        });
      }
    }

    // Update vault password snapshot on active vault shares
    const vaultShares = await Shares.find({ userId: req.userId, isVaultDoc: true, isActive: true });
    for (const share of vaultShares) {
      await Shares.findByIdAndUpdate(share._id, { vaultPasswordSnapshot: newPassword });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await Users.findByIdAndUpdate(req.userId, {
      vaultPasswordHash: newHash,
      vaultPasswordLastChangedAt: new Date().toISOString()
    });

    const autoLockMinutes = user.settings?.vaultAutoLockMinutes || 10;
    const vaultToken = jwt.sign(
      { userId: req.userId, vaultPassword: newPassword },
      VAULT_JWT_SECRET,
      { expiresIn: `${autoLockMinutes}m` }
    );

    await logActivity({
      userId: req.userId,
      action: 'vault_password_change',
      details: 'Vault password changed successfully',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: 'Vault password updated successfully.',
      vaultToken,
      expiresInMinutes: autoLockMinutes
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 5. FORGOT VAULT PASSWORD - Step 1: Request OTP
router.post('/reset-request', requireAuth, async (req, res) => {
  try {
    const user = await Users.findById(req.userId);
    const target = user.email || user.phone;

    const otpResult = await sendOtp({
      target,
      type: 'vault_reset',
      metadata: { userId: req.userId }
    });

    return res.json({
      success: true,
      message: `Vault reset verification code sent to ${target}`,
      target,
      devOtp: otpResult.devOtp,
      expiresAt: otpResult.expiresAt
    });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

// 6. FORGOT VAULT PASSWORD - Step 2: Confirm with OTP + Account Password
router.post('/reset-confirm', requireAuth, async (req, res) => {
  try {
    const { otpCode, accountPassword, newVaultPassword } = req.body;
    if (!otpCode || !accountPassword || !newVaultPassword) {
      return res.status(400).json({
        success: false,
        message: 'OTP code, account password, and new vault password are required.'
      });
    }

    if (newVaultPassword.length < 8) {
      return res.status(400).json({ success: false, message: 'New vault password must be at least 8 characters.' });
    }

    const user = await Users.findById(req.userId);

    // Verify Account Password
    if (!user.password) {
      return res.status(400).json({
        success: false,
        message: 'This Google-linked account has no login password set. Please set an account password via Forgot Password first.'
      });
    }
    const passwordMatch = await bcrypt.compare(accountPassword, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ success: false, message: 'Incorrect account login password.' });
    }

    // Verify OTP
    const target = user.email || user.phone;
    const { verified } = await verifyOtp({
      target,
      type: 'vault_reset',
      code: otpCode
    });

    if (!verified) {
      return res.status(400).json({ success: false, message: 'Invalid or expired OTP.' });
    }

    const newHash = await bcrypt.hash(newVaultPassword, 10);
    await Users.findByIdAndUpdate(req.userId, {
      vaultPasswordHash: newHash,
      vaultPasswordLastChangedAt: new Date().toISOString(),
      vaultFailedAttempts: 0,
      vaultLockedUntil: null
    });

    await logActivity({
      userId: req.userId,
      action: 'vault_reset',
      details: 'Vault password was reset using OTP and account password verification',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: 'Vault password has been successfully reset! You can now unlock your vault.'
    });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

module.exports = router;
