const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { requireAuth } = require('../middleware/auth');
const { optionalVaultToken } = require('../middleware/vaultAuth');
const { Shares, Documents, Users } = require('../db');
const { logActivity } = require('../services/activityService');
const { readFile } = require('../services/storageService');

// 1. GENERATE READ-ONLY SHARE LINK
router.post('/docs/:id/share', requireAuth, optionalVaultToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { expiresInHours = 24, password, maxViews } = req.body;

    const doc = await Documents.findOne({ _id: id, userId: req.userId });
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }

    if (doc.isProtected && !req.vault?.unlocked) {
      return res.status(403).json({
        success: false,
        message: 'This document is in the Protected Vault. Unlock your vault before creating a share link.',
        code: 'VAULT_LOCKED'
      });
    }

    // Generate random 32-char hex token
    const token = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000).toISOString();

    let passwordHash = null;
    if (password && password.trim()) {
      passwordHash = await bcrypt.hash(password.trim(), 10);
    }

    const shareRecord = await Shares.create({
      userId: req.userId,
      documentId: doc._id,
      token,
      title: doc.title,
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      size: doc.size,
      expiresAt,
      passwordHash,
      isPasswordProtected: !!passwordHash,
      maxViews: maxViews ? Number(maxViews) : null,
      viewsCount: 0,
      lastViewedAt: null,
      isActive: true,
      // If doc is encrypted in vault, store decrypted buffer copy or decryption vaultKey securely in share record
      isVaultDoc: doc.isProtected,
      vaultPasswordSnapshot: doc.isProtected ? req.vault?.vaultPassword : null
    });

    await logActivity({
      userId: req.userId,
      action: 'share_create',
      details: `Created secure share link for "${doc.title}" (Expires in ${expiresInHours}h)`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    const origin = req.headers.origin || `${req.protocol}://${req.get('host')}`;
    const shareUrl = `${origin.replace(/\/$/, '')}/s/${token}`;

    return res.status(201).json({
      success: true,
      message: 'Secure share link generated successfully',
      shareUrl,
      token,
      expiresAt,
      share: shareRecord
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 2. LIST ACTIVE USER SHARE LINKS
router.get('/shares', requireAuth, async (req, res) => {
  try {
    const shares = await Shares.find({ userId: req.userId });
    shares.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const enriched = shares.map(s => {
      const isExpired = new Date(s.expiresAt).getTime() < Date.now();
      const isMaxReached = s.maxViews && s.viewsCount >= s.maxViews;
      return {
        ...s,
        isExpired,
        isRevoked: !s.isActive,
        isAccessible: s.isActive && !isExpired && !isMaxReached
      };
    });

    return res.json({ success: true, shares: enriched });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 3. REVOKE SHARE LINK
router.delete('/shares/:token', requireAuth, async (req, res) => {
  try {
    const { token } = req.params;
    const share = await Shares.findOne({ token, userId: req.userId });

    if (!share) {
      return res.status(404).json({ success: false, message: 'Share link not found' });
    }

    await Shares.findByIdAndUpdate(share._id, { isActive: false });

    await logActivity({
      userId: req.userId,
      action: 'share_revoke',
      details: `Revoked share link for "${share.title}"`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({ success: true, message: 'Share link has been revoked' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 4. PUBLIC ACCESS: GET SHARE INFO (/s/:token)
router.get('/public/share/:token', async (req, res) => {
  try {
    const { token } = req.params;
    const share = await Shares.findOne({ token });

    if (!share || !share.isActive) {
      return res.status(404).json({
        success: false,
        message: 'This share link is invalid or has been revoked by the student.'
      });
    }

    if (new Date(share.expiresAt).getTime() < Date.now()) {
      return res.status(410).json({
        success: false,
        message: 'This share link has expired.'
      });
    }

    if (share.maxViews && share.viewsCount >= share.maxViews) {
      return res.status(410).json({
        success: false,
        message: 'This link has reached its maximum view limit.'
      });
    }

    const student = await Users.findById(share.userId);

    return res.json({
      success: true,
      share: {
        title: share.title,
        originalName: share.originalName,
        mimeType: share.mimeType,
        size: share.size,
        expiresAt: share.expiresAt,
        isPasswordProtected: share.isPasswordProtected,
        studentName: student ? student.name : 'Verified Student',
        viewsCount: share.viewsCount
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 5. PUBLIC ACCESS: STREAM SHARED FILE CONTENT
router.get('/public/share/:token/file', async (req, res) => {
  try {
    const { token } = req.params;
    const { password } = req.query;

    const share = await Shares.findOne({ token });
    if (!share || !share.isActive) {
      return res.status(404).json({ success: false, message: 'Share link invalid or revoked' });
    }

    if (new Date(share.expiresAt).getTime() < Date.now()) {
      return res.status(410).json({ success: false, message: 'Share link has expired' });
    }

    if (share.maxViews && share.viewsCount >= share.maxViews) {
      return res.status(410).json({ success: false, message: 'Maximum views reached' });
    }

    if (share.isPasswordProtected) {
      if (!password) {
        return res.status(401).json({ success: false, message: 'Password required to view this document' });
      }
      const match = await bcrypt.compare(password, share.passwordHash);
      if (!match) {
        return res.status(401).json({ success: false, message: 'Incorrect link password' });
      }
    }

    const doc = await Documents.findById(share.documentId);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Document no longer exists' });
    }

    const fileBuffer = await readFile(
      doc.storedFilename,
      doc.isEncrypted,
      share.vaultPasswordSnapshot || null
    );

    // Increment view count
    await Shares.findByIdAndUpdate(share._id, {
      viewsCount: (share.viewsCount || 0) + 1,
      lastViewedAt: new Date().toISOString()
    });

    await logActivity({
      userId: share.userId,
      action: 'share_view',
      details: `Shared link for "${share.title}" was opened`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    const isDownload = req.query.download === 'true';
    const baseName = doc.originalName || doc.title || 'document';
    const safeFilename = baseName.replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${safeFilename}"; filename*=UTF-8''${encodeURIComponent(baseName)}`
    );
    res.setHeader('Content-Length', fileBuffer.length);

    return res.end(fileBuffer);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
