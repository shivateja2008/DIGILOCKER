const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { Users } = require('../db');

// Evaluate student eligibility against specified criteria
router.post('/', requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const academic = user.academicProfile || {
      percentage: 0,
      backlogs: 0,
      graduationYear: new Date().getFullYear(),
      degree: 'B.Tech'
    };

    const {
      companyName = 'Company / Opportunity',
      minPercentage = 60,
      maxBacklogs = 0,
      eligibleYears = [],
      requiredDegree = ''
    } = req.body;

    const studentPct = Number(academic.percentage) || 0;
    const studentBacklogs = Number(academic.backlogs) || 0;
    const studentGradYear = Number(academic.graduationYear) || new Date().getFullYear();

    const minPctNum = Number(minPercentage);
    const maxBacklogsNum = Number(maxBacklogs);

    const reasons = [];
    let isEligible = true;

    // Check Percentage / CGPA
    if (studentPct < minPctNum) {
      isEligible = false;
      const shortBy = (minPctNum - studentPct).toFixed(1);
      reasons.push(`Percentage is ${studentPct}%, which is short by ${shortBy}% (Minimum required: ${minPctNum}%).`);
    }

    // Check Active Backlogs
    if (studentBacklogs > maxBacklogsNum) {
      isEligible = false;
      reasons.push(`You currently have ${studentBacklogs} active backlog(s). Company allows a maximum of ${maxBacklogsNum}.`);
    }

    // Check Graduation Year
    if (Array.isArray(eligibleYears) && eligibleYears.length > 0) {
      const yearNums = eligibleYears.map(Number);
      if (!yearNums.includes(studentGradYear)) {
        isEligible = false;
        reasons.push(`Graduation year ${studentGradYear} is not eligible. Allowed batch(es): ${eligibleYears.join(', ')}.`);
      }
    }

    // Check Degree
    if (requiredDegree && requiredDegree.trim()) {
      if (academic.degree && academic.degree.toLowerCase() !== requiredDegree.toLowerCase()) {
        isEligible = false;
        reasons.push(`Degree "${academic.degree}" does not match required branch "${requiredDegree}".`);
      }
    }

    return res.json({
      success: true,
      result: {
        isEligible,
        companyName,
        status: isEligible ? 'Eligible' : 'Not Eligible',
        studentProfile: {
          percentage: studentPct,
          backlogs: studentBacklogs,
          graduationYear: studentGradYear,
          degree: academic.degree
        },
        criteria: {
          minPercentage: minPctNum,
          maxBacklogs: maxBacklogsNum,
          eligibleYears,
          requiredDegree
        },
        reasons: isEligible
          ? [`You satisfy all eligibility criteria for ${companyName}! You are ready to apply.`]
          : reasons
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
