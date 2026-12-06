const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { requireAuth } = require('../middleware/auth');
const { Users } = require('../db');
const { logActivity } = require('../services/activityService');

// Change account password
router.put('/', requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Current password and new password are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
    }

    const user = await Users.findById(req.userId);
    if (!user.password) {
      return res.status(400).json({
        success: false,
        message: 'No account password is set for this Google-linked account. Use Forgot Password on the login page to set one.'
      });
    }
    const isCurrentValid = await bcrypt.compare(currentPassword, user.password);
    if (!isCurrentValid) {
      return res.status(401).json({ success: false, message: 'Current account password is incorrect' });
    }

    const isSame = await bcrypt.compare(newPassword, user.password);
    if (isSame) {
      return res.status(400).json({ success: false, message: 'New password cannot be the same as your old password' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await Users.findByIdAndUpdate(req.userId, {
      password: hashedPassword,
      passwordLastChangedAt: new Date().toISOString()
    });

    await logActivity({
      userId: req.userId,
      action: 'password_change',
      details: 'Account password changed by student',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({ success: true, message: 'Password changed successfully' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Password audit info (when last changed)
router.get('/info', requireAuth, async (req, res) => {
  try {
    const user = await Users.findById(req.userId);
    return res.json({
      success: true,
      passwordInfo: {
        accountPasswordLastChangedAt: user.passwordLastChangedAt || user.createdAt,
        vaultPasswordLastChangedAt: user.vaultPasswordLastChangedAt || null,
        hasVaultPassword: !!user.vaultPasswordHash
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
