const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { PersonalInfo } = require('../db');
const { logActivity } = require('../services/activityService');

// 1. GET ALL PERSONAL INFO ITEMS
router.get('/', requireAuth, async (req, res) => {
  try {
    const items = await PersonalInfo.find({ userId: req.userId });
    items.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    return res.json({ success: true, items });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 2. ADD PERSONAL INFO ITEM
router.post('/', requireAuth, async (req, res) => {
  try {
    const { label, value, category = 'General', isSensitive = true } = req.body;
    if (!label || !value) {
      return res.status(400).json({ success: false, message: 'Label and value are required' });
    }

    const item = await PersonalInfo.create({
      userId: req.userId,
      label: label.trim(),
      value: value.trim(),
      category: category.trim(),
      isSensitive: !!isSensitive
    });

    await logActivity({
      userId: req.userId,
      action: 'info_add',
      details: `Added personal info field "${label}"`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.status(201).json({ success: true, item });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 3. UPDATE PERSONAL INFO ITEM
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { label, value, category, isSensitive } = req.body;

    const existing = await PersonalInfo.findOne({ _id: id, userId: req.userId });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Personal info item not found' });
    }

    const updates = {};
    if (label) updates.label = label.trim();
    if (value) updates.value = value.trim();
    if (category) updates.category = category.trim();
    if (isSensitive !== undefined) updates.isSensitive = !!isSensitive;

    const updated = await PersonalInfo.findByIdAndUpdate(id, updates);

    return res.json({ success: true, message: 'Item updated successfully', item: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 4. DELETE PERSONAL INFO ITEM
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await PersonalInfo.findOne({ _id: id, userId: req.userId });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }

    await PersonalInfo.findByIdAndDelete(id);

    await logActivity({
      userId: req.userId,
      action: 'info_delete',
      details: `Deleted personal info field "${existing.label}"`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({ success: true, message: 'Item deleted successfully' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
