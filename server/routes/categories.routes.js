const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { verifyVaultToken } = require('../middleware/vaultAuth');
const { Categories, Documents } = require('../db');
const { logActivity } = require('../services/activityService');
const { reencryptStoredFile } = require('../services/storageService');

// 1. GET ALL CATEGORIES WITH DOCUMENT COUNTS
router.get('/', requireAuth, async (req, res) => {
  try {
    const categories = await Categories.find({ userId: req.userId });
    const documents = await Documents.find({ userId: req.userId, isTrash: { $ne: true } });

    const enriched = categories.map(cat => {
      const fileCount = documents.filter(doc => doc.categoryId === cat._id).length;
      return {
        ...cat,
        fileCount
      };
    });

    return res.json({ success: true, categories: enriched });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 2. CREATE CUSTOM CATEGORY
router.post('/', requireAuth, async (req, res) => {
  try {
    const { name, color = 'blue', icon = 'Folder' } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Category name is required' });
    }

    const trimmed = name.trim();
    const existing = await Categories.findOne({ userId: req.userId, name: trimmed });
    if (existing) {
      return res.status(400).json({ success: false, message: 'A category with this name already exists' });
    }

    const newCategory = await Categories.create({
      userId: req.userId,
      name: trimmed,
      icon,
      color,
      isProtected: false,
      isDefault: false
    });

    await logActivity({
      userId: req.userId,
      action: 'category_create',
      details: `Created custom category "${trimmed}"`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.status(201).json({ success: true, category: { ...newCategory, fileCount: 0 } });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 3. RENAME CATEGORY
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, color, icon } = req.body;

    const category = await Categories.findOne({ _id: id, userId: req.userId });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    if (category.name === 'Protected Certificates' && name && name !== 'Protected Certificates') {
      return res.status(400).json({ success: false, message: 'The primary Protected Certificates vault folder cannot be renamed' });
    }

    const updates = {};
    if (name && name.trim()) updates.name = name.trim();
    if (color) updates.color = color;
    if (icon) updates.icon = icon;

    const updated = await Categories.findByIdAndUpdate(id, updates);

    if (updates.name && updates.name !== category.name) {
      await Documents.updateMany(
        { categoryId: id, userId: req.userId },
        { categoryName: updates.name }
      );
    }

    await logActivity({
      userId: req.userId,
      action: 'category_rename',
      details: `Renamed category to "${updated.name}"`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({ success: true, category: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 4. TOGGLE VAULT PROTECTION ("Lock this folder")
router.put('/:id/lock', requireAuth, verifyVaultToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { isProtected } = req.body;

    const category = await Categories.findOne({ _id: id, userId: req.userId });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    if (category.name === 'Protected Certificates') {
      return res.status(400).json({ success: false, message: 'The default Protected Certificates folder is always locked' });
    }

    const targetProtected = !!isProtected;
    const docsInCategory = await Documents.find({ categoryId: id, userId: req.userId });
    for (const doc of docsInCategory) {
      if (doc.storedFilename && doc.isEncrypted !== targetProtected) {
        if (targetProtected && req.vault?.vaultPassword) {
          await reencryptStoredFile(doc.storedFilename, {
            fromEncrypted: !!doc.isEncrypted,
            fromPassword: req.vault.vaultPassword,
            toEncrypted: true,
            toPassword: req.vault.vaultPassword
          });
          await Documents.findByIdAndUpdate(doc._id, { isProtected: true, isEncrypted: true });
        } else if (!targetProtected && doc.isEncrypted && req.vault?.vaultPassword) {
          await reencryptStoredFile(doc.storedFilename, {
            fromEncrypted: true,
            fromPassword: req.vault.vaultPassword,
            toEncrypted: false,
            toPassword: null
          });
          await Documents.findByIdAndUpdate(doc._id, { isProtected: false, isEncrypted: false });
        } else {
          await Documents.findByIdAndUpdate(doc._id, { isProtected: targetProtected });
        }
      } else {
        await Documents.findByIdAndUpdate(doc._id, { isProtected: targetProtected });
      }
    }

    const updated = await Categories.findByIdAndUpdate(id, { isProtected: targetProtected });

    await logActivity({
      userId: req.userId,
      action: 'category_protection_change',
      details: `${isProtected ? 'Locked' : 'Unlocked'} folder "${category.name}" with vault protection`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({ success: true, message: `Folder "${category.name}" is now ${isProtected ? 'locked with Vault' : 'standard'}`, category: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 5. DELETE CATEGORY (Move files to "Other" option)
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { moveToOther = 'true' } = req.query;

    const category = await Categories.findOne({ _id: id, userId: req.userId });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    if (category.isDefault || category.name === 'Other' || category.name === 'Protected Certificates') {
      return res.status(400).json({ success: false, message: 'Default system categories cannot be deleted' });
    }

    // Check files inside
    const files = await Documents.find({ categoryId: id, userId: req.userId });
    if (files.length > 0) {
      if (moveToOther === 'true') {
        const otherCategory = await Categories.findOne({ userId: req.userId, name: 'Other' });
        const targetId = otherCategory ? otherCategory._id : null;
        await Documents.updateMany(
          { categoryId: id, userId: req.userId },
          { categoryId: targetId, categoryName: 'Other', isProtected: false }
        );
      } else {
        // Mark files as trash
        await Documents.updateMany(
          { categoryId: id, userId: req.userId },
          { isTrash: true, trashedAt: new Date().toISOString() }
        );
      }
    }

    await Categories.findByIdAndDelete(id);

    await logActivity({
      userId: req.userId,
      action: 'category_delete',
      details: `Deleted category "${category.name}" (${files.length} documents moved to ${moveToOther === 'true' ? 'Other' : 'Trash'})`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: `Category "${category.name}" deleted successfully.`
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
