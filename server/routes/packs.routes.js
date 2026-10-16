const express = require('express');
const router = express.Router();

// Opportunity packs route has been completely retired
router.all('*', (req, res) => {
  res.status(404).json({ success: false, message: 'Opportunity packs feature has been removed' });
});

module.exports = router;
