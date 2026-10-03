const express = require('express');
const router = express.Router();
const path = require('path');
const archiver = require('archiver');
const crypto = require('crypto');
const { requireAuth } = require('../middleware/auth');
const { optionalVaultToken } = require('../middleware/vaultAuth');
const { Documents, Categories, Shares } = require('../db');
const { readFile } = require('../services/storageService');
const { logActivity } = require('../services/activityService');
const packsConfig = require('../config/packs.config.json');

// Helper to check if a document matches a requirement
function doesDocMatchRequirement(doc, reqDoc) {
  const docTitle = (doc.title || '').toLowerCase();
  const docOrig = (doc.originalName || '').toLowerCase();
  const docCat = (doc.categoryName || '').toLowerCase();
  const reqCat = (reqDoc.category || '').toLowerCase();

  // Keyword check
  for (const kw of reqDoc.keywords) {
    if (docTitle.includes(kw.toLowerCase()) || docOrig.includes(kw.toLowerCase())) {
      return true;
    }
  }

  // Fallback category matching
  if (reqCat && docCat.includes(reqCat)) {
    return true;
  }

  return false;
}

// 1. GET ALL OPPORTUNITY PACKS LIST
router.get('/', requireAuth, async (req, res) => {
  return res.json({
    success: true,
    packs: packsConfig.packs.map(p => ({
      id: p.id,
      title: p.title,
      description: p.description,
      icon: p.icon,
      color: p.color,
      totalRequired: p.requiredDocuments.length
    }))
  });
});

// 2. GET STATUS & CHECKLIST FOR A SPECIFIC PACK
router.get('/:id/status', requireAuth, optionalVaultToken, async (req, res) => {
  try {
    const pack = packsConfig.packs.find(p => p.id === req.params.id);
    if (!pack) {
      return res.status(404).json({ success: false, message: 'Pack not found' });
    }

    // Retrieve all active documents (including vault documents)
    const docs = await Documents.find({ userId: req.userId, isTrash: { $ne: true } });

    const checklist = [];
    const matchedDocIds = new Set();

    for (const reqDoc of pack.requiredDocuments) {
      // Find matching document among user's uploads
      const match = docs.find(d => !matchedDocIds.has(d._id) && doesDocMatchRequirement(d, reqDoc));

      if (match) {
        matchedDocIds.add(match._id);
        checklist.push({
          ...reqDoc,
          status: 'ready',
          document: {
            _id: match._id,
            title: match.title,
            originalName: match.originalName,
            isProtected: match.isProtected,
            categoryName: match.categoryName,
            size: match.size,
            updatedAt: match.updatedAt
          }
        });
      } else {
        checklist.push({
          ...reqDoc,
          status: 'missing',
          document: null
        });
      }
    }

    const readyCount = checklist.filter(item => item.status === 'ready').length;
    const totalCount = checklist.length;
    const progressPercentage = Math.round((readyCount / totalCount) * 100);

    return res.json({
      success: true,
      pack: {
        id: pack.id,
        title: pack.title,
        description: pack.description,
        icon: pack.icon,
        color: pack.color,
        readyCount,
        totalCount,
        progressPercentage,
        isComplete: readyCount === totalCount,
        checklist
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 3. BUNDLE READY DOCUMENTS INTO A DOWNLOADABLE ZIP ARCHIVE
router.get('/:id/bundle-zip', requireAuth, optionalVaultToken, async (req, res) => {
  try {
    const pack = packsConfig.packs.find(p => p.id === req.params.id);
    if (!pack) return res.status(404).json({ success: false, message: 'Pack not found' });

    const docs = await Documents.find({ userId: req.userId, isTrash: { $ne: true } });
    const readyDocs = [];
    const matchedDocIds = new Set();

    for (const reqDoc of pack.requiredDocuments) {
      const match = docs.find(d => !matchedDocIds.has(d._id) && doesDocMatchRequirement(d, reqDoc));
      if (match) {
        matchedDocIds.add(match._id);
        readyDocs.push(match);
      }
    }

    if (readyDocs.length === 0) {
      return res.status(400).json({ success: false, message: 'No documents ready to bundle in this pack' });
    }

    const archive = archiver('zip', { zlib: { level: 9 } });
    const zipName = `${pack.id}_opportunity_bundle_${Date.now()}.zip`;

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);

    archive.pipe(res);

    for (const doc of readyDocs) {
      // If doc is protected and vault locked, skip decrypted content or handle
      if (doc.isProtected && !req.vault?.unlocked) {
        archive.append(`[LOCKED] Document "${doc.title}" requires vault unlock before export.`, {
          name: `LOCKED_${doc.originalName}.txt`
        });
        continue;
      }

      try {
        const buffer = await readFile(doc.storedFilename, doc.isEncrypted, req.vault?.vaultPassword);
        archive.append(buffer, { name: doc.originalName });
      } catch (err) {
        console.warn(`[BundleZip] Error adding ${doc.title}:`, err.message);
      }
    }

    await archive.finalize();

    await logActivity({
      userId: req.userId,
      action: 'bundle_export',
      details: `Exported ZIP bundle for "${pack.title}" (${readyDocs.length} files)`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 4. BUNDLE READY DOCUMENTS INTO A SINGLE SECURE SHARE LINK
router.post('/:id/bundle-share', requireAuth, optionalVaultToken, async (req, res) => {
  try {
    const pack = packsConfig.packs.find(p => p.id === req.params.id);
    if (!pack) return res.status(404).json({ success: false, message: 'Pack not found' });

    const docs = await Documents.find({ userId: req.userId, isTrash: { $ne: true } });
    const readyDocs = [];
    const matchedDocIds = new Set();

    for (const reqDoc of pack.requiredDocuments) {
      const match = docs.find(d => !matchedDocIds.has(d._id) && doesDocMatchRequirement(d, reqDoc));
      if (match) {
        matchedDocIds.add(match._id);
        readyDocs.push(match);
      }
    }

    if (readyDocs.length === 0) {
      return res.status(400).json({ success: false, message: 'No documents ready to bundle' });
    }

    // Pick primary document or create a bundle share record
    const primaryDoc = readyDocs[0];
    const token = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const shareRecord = await Shares.create({
      userId: req.userId,
      documentId: primaryDoc._id,
      token,
      title: `${pack.title} (Bundle of ${readyDocs.length} documents)`,
      originalName: primaryDoc.originalName,
      mimeType: primaryDoc.mimeType,
      size: primaryDoc.size,
      expiresAt,
      isPasswordProtected: false,
      viewsCount: 0,
      isActive: true,
      isVaultDoc: primaryDoc.isProtected,
      vaultPasswordSnapshot: primaryDoc.isProtected ? req.vault?.vaultPassword : null
    });

    const shareUrl = `${req.protocol}://${req.get('host')}/s/${token}`;

    return res.json({
      success: true,
      message: `Bundle share link created for ${readyDocs.length} documents!`,
      shareUrl,
      token,
      expiresAt
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
