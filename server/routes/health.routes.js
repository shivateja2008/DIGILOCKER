const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { Documents, Users } = require('../db');

// Helper to check name similarity / mismatch
function checkNameMismatch(studentName, docName) {
  if (!docName || !docName.trim()) return false;
  const sNorm = studentName.trim().toLowerCase().replace(/[^a-z]/g, '');
  const dNorm = docName.trim().toLowerCase().replace(/[^a-z]/g, '');

  if (sNorm === dNorm) return false;

  // If one is initial (e.g., 'rahulk' vs 'rahulkumar') or parts differ
  return true;
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const docs = await Documents.find({ userId: req.userId, isTrash: { $ne: true } });

    const now = Date.now();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

    let score = 100;
    const issues = [];
    const recommendedActions = [];

    // 1. Core Uploads Check (+40 points baseline)
    const essentialCategories = ['Identity', 'Academic', 'Certificates'];
    const uploadedCategories = new Set(docs.map(d => d.categoryName));
    const missingCategories = essentialCategories.filter(cat => !uploadedCategories.has(cat));

    if (missingCategories.length > 0) {
      const deduction = missingCategories.length * 10;
      score -= deduction;
      issues.push(`Missing documents in essential categories: ${missingCategories.join(', ')}`);
      recommendedActions.push({
        priority: 1,
        title: `Upload your ${missingCategories[0]} document`,
        action: 'upload',
        gain: `+${10} pts`,
        description: `Add documents to your ${missingCategories[0]} folder to improve completion.`
      });
    }

    // 2. Expired Documents Check (-20 points each, capped at 30)
    const expiredDocs = docs.filter(d => d.expiryDate && new Date(d.expiryDate).getTime() < now);
    if (expiredDocs.length > 0) {
      const deduction = Math.min(30, expiredDocs.length * 15);
      score -= deduction;
      issues.push(`${expiredDocs.length} document(s) have expired.`);
      recommendedActions.push({
        priority: 2,
        title: `Update ${expiredDocs[0].title}`,
        action: 'replace',
        gain: `+${Math.min(15, deduction)} pts`,
        description: `This document expired on ${new Date(expiredDocs[0].expiryDate).toLocaleDateString()}. Upload an updated renewal copy.`
      });
    }

    // 3. Expiring Soon (Within 30 Days) (-10 points each, capped at 20)
    const expiringSoonDocs = docs.filter(d => {
      if (!d.expiryDate) return false;
      const expTime = new Date(d.expiryDate).getTime();
      return expTime >= now && expTime <= now + thirtyDaysMs;
    });

    if (expiringSoonDocs.length > 0) {
      const deduction = Math.min(20, expiringSoonDocs.length * 10);
      score -= deduction;
      issues.push(`${expiringSoonDocs.length} document(s) expiring within 30 days.`);
      if (recommendedActions.length < 3) {
        recommendedActions.push({
          priority: 3,
          title: `Prepare renewal for ${expiringSoonDocs[0].title}`,
          action: 'remind',
          gain: `+${Math.min(10, deduction)} pts`,
          description: `Expiring soon. Ensure you have the updated renewal ready.`
        });
      }
    }

    // 4. Duplicate Files Check (-5 points each, capped at 15)
    const hashMap = {};
    docs.forEach(d => {
      if (d.hash) {
        hashMap[d.hash] = (hashMap[d.hash] || 0) + 1;
      }
    });
    const duplicateCount = Object.values(hashMap).filter(count => count > 1).length;
    if (duplicateCount > 0) {
      const deduction = Math.min(15, duplicateCount * 5);
      score -= deduction;
      issues.push(`${duplicateCount} duplicate file(s) consuming extra storage.`);
      if (recommendedActions.length < 3) {
        recommendedActions.push({
          priority: 4,
          title: 'Clean up duplicate uploads',
          action: 'cleanup',
          gain: `+${deduction} pts`,
          description: 'Use the "Free up space" tool to remove redundant copies of the same file.'
        });
      }
    }

    // 5. Name Mismatch Check (-15 points if mismatch detected)
    const mismatchedDocs = docs.filter(d => d.nameOnDocument && checkNameMismatch(user.name, d.nameOnDocument));
    if (mismatchedDocs.length > 0) {
      score -= 15;
      issues.push(`Name variation detected on "${mismatchedDocs[0].title}" ("${mismatchedDocs[0].nameOnDocument}" vs account name "${user.name}")`);
      if (recommendedActions.length < 3) {
        recommendedActions.push({
          priority: 2,
          title: `Resolve name mismatch on ${mismatchedDocs[0].title}`,
          action: 'verify_name',
          gain: '+15 pts',
          description: `Document name "${mismatchedDocs[0].nameOnDocument}" doesn't fully match profile name "${user.name}". Verify or add an affidavit before placement rounds.`
        });
      }
    }

    // Ensure score is bounded between 10 and 100
    const finalScore = Math.max(10, Math.min(100, score));

    // Sort top 3 recommendations
    recommendedActions.sort((a, b) => a.priority - b.priority);

    let status = 'Excellent';
    let statusColor = 'emerald';
    if (finalScore < 60) {
      status = 'Needs Attention';
      statusColor = 'rose';
    } else if (finalScore < 80) {
      status = 'Good';
      statusColor = 'amber';
    }

    return res.json({
      success: true,
      healthScore: {
        score: finalScore,
        status,
        statusColor,
        totalDocuments: docs.length,
        expiredCount: expiredDocs.length,
        expiringSoonCount: expiringSoonDocs.length,
        duplicateCount,
        mismatchedCount: mismatchedDocs.length,
        issues,
        topActions: recommendedActions.slice(0, 3),
        expiringDocs: expiringSoonDocs.map(d => ({
          _id: d._id,
          title: d.title,
          categoryName: d.categoryName,
          expiryDate: d.expiryDate,
          daysLeft: Math.ceil((new Date(d.expiryDate).getTime() - now) / (1000 * 60 * 60 * 24))
        })),
        expiredDocsList: expiredDocs.map(d => ({
          _id: d._id,
          title: d.title,
          categoryName: d.categoryName,
          expiryDate: d.expiryDate
        }))
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
