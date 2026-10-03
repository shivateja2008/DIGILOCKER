const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { getUserLogs } = require('../services/activityService');

router.get('/', requireAuth, async (req, res) => {
  try {
    const { action, limit = 100 } = req.query;
    let logs = await getUserLogs(req.userId, Number(limit));

    if (action) {
      logs = logs.filter(l => l.action === action);
    }

    return res.json({ success: true, logs });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
