const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { Documents, Categories } = require('../db');
const { getUserQuotaBytes, getUserUsedStorage, deleteFile } = require('../services/storageService');
const { logActivity } = require('../services/activityService');
const plansConfig = require('../config/plans.config.json');

// 1. GET STORAGE STATUS & USAGE METRICS
router.get('/', requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const maxBytes = getUserQuotaBytes(user);
    const usedBytes = await getUserUsedStorage(req.userId);
    const plan = plansConfig.plans.find(p => p.id === (user.plan || 'free')) || plansConfig.plans[0];

    const usedPercentage = Math.min(100, (usedBytes / maxBytes) * 100);
    const freeBytes = Math.max(0, maxBytes - usedBytes);

    let alertLevel = 'normal';
    if (usedPercentage >= 95) alertLevel = 'critical';
    else if (usedPercentage >= 80) alertLevel = 'warning';

    return res.json({
      success: true,
      storage: {
        usedBytes,
        maxBytes,
        freeBytes,
        usedMB: (usedBytes / (1024 * 1024)).toFixed(1),
        maxMB: (maxBytes / (1024 * 1024)).toFixed(0),
        freeMB: (freeBytes / (1024 * 1024)).toFixed(1),
        usedPercentage: parseFloat(usedPercentage.toFixed(1)),
        alertLevel, // normal | warning (80%) | critical (95%)
        plan: {
          id: plan.id,
          name: plan.name,
          storageGB: plan.storageGB,
          expiresAt: user.planExpiresAt
        }
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 2. GET BREAKDOWN BY CATEGORY & FILE TYPE
router.get('/breakdown', requireAuth, async (req, res) => {
  try {
    const docs = await Documents.find({ userId: req.userId });
    const categories = await Categories.find({ userId: req.userId });

    // Category breakdown
    const categoryMap = {};
    categories.forEach(c => {
      categoryMap[c._id] = { name: c.name, color: c.color || 'blue', size: 0, count: 0 };
    });

    // File type breakdown
    const typeMap = {
      PDF: { label: 'PDF Documents', size: 0, count: 0, color: 'rose' },
      Image: { label: 'Images (JPG/PNG)', size: 0, count: 0, color: 'blue' },
      Document: { label: 'Office & Word', size: 0, count: 0, color: 'indigo' },
      Video: { label: 'Videos (MP4)', size: 0, count: 0, color: 'purple' },
      Archive: { label: 'ZIP & Projects', size: 0, count: 0, color: 'amber' },
      Other: { label: 'Other Files', size: 0, count: 0, color: 'slate' }
    };

    let trashSize = 0;
    let trashCount = 0;

    docs.forEach(doc => {
      const sz = doc.size || 0;
      if (doc.isTrash) {
        trashSize += sz;
        trashCount++;
      } else {
        if (categoryMap[doc.categoryId]) {
          categoryMap[doc.categoryId].size += sz;
          categoryMap[doc.categoryId].count++;
        }
        const group = doc.fileGroup || 'Other';
        if (typeMap[group]) {
          typeMap[group].size += sz;
          typeMap[group].count++;
        } else {
          typeMap.Other.size += sz;
          typeMap.Other.count++;
        }
      }
    });

    const categoryBreakdown = Object.values(categoryMap).filter(c => c.size > 0 || c.count > 0);
    const typeBreakdown = Object.entries(typeMap).map(([key, val]) => ({
      key,
      ...val
    })).filter(t => t.size > 0);

    return res.json({
      success: true,
      categoryBreakdown,
      typeBreakdown,
      trash: { size: trashSize, count: trashCount }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 3. FREE UP SPACE HELPER: LARGEST FILES
router.get('/large-files', requireAuth, async (req, res) => {
  try {
    const docs = await Documents.find({ userId: req.userId, isTrash: { $ne: true } });
    docs.sort((a, b) => (b.size || 0) - (a.size || 0));
    const topFiles = docs.slice(0, 10);
    return res.json({ success: true, files: topFiles });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 4. FREE UP SPACE HELPER: DUPLICATE FILES (Identical SHA-256 hash)
router.get('/duplicates', requireAuth, async (req, res) => {
  try {
    const docs = await Documents.find({ userId: req.userId, isTrash: { $ne: true } });
    const hashMap = {};

    docs.forEach(doc => {
      if (!doc.hash) return;
      if (!hashMap[doc.hash]) hashMap[doc.hash] = [];
      hashMap[doc.hash].push(doc);
    });

    const duplicateGroups = Object.keys(hashMap)
      .filter(h => hashMap[h].length > 1)
      .map(h => ({
        hash: h,
        count: hashMap[h].length,
        potentialSavingsBytes: (hashMap[h].length - 1) * hashMap[h][0].size,
        files: hashMap[h]
      }));

    return res.json({ success: true, duplicateGroups });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 5. EMPTY TRASH (Permanently delete all items in trash)
router.post('/empty-trash', requireAuth, async (req, res) => {
  try {
    const trashDocs = await Documents.find({ userId: req.userId, isTrash: true });
    let freedBytes = 0;

    for (const doc of trashDocs) {
      freedBytes += doc.size || 0;
      if (doc.storedFilename) {
        await deleteFile(doc.storedFilename);
      }
    }

    await Documents.deleteMany({ userId: req.userId, isTrash: true });

    await logActivity({
      userId: req.userId,
      action: 'empty_trash',
      details: `Emptied trash (${trashDocs.length} files removed, ${(freedBytes / (1024 * 1024)).toFixed(1)} MB freed)`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: `Trash emptied! Freed ${(freedBytes / (1024 * 1024)).toFixed(1)} MB.`,
      freedBytes
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
