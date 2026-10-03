const { ActivityLogs } = require('../db');

async function logActivity({ userId, action, details, ip = '', userAgent = '', metadata = {} }) {
  try {
    return await ActivityLogs.create({
      userId,
      action,
      details,
      ip: ip.replace('::ffff:', ''),
      userAgent,
      metadata,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('[ActivityLog] Failed to record log:', err.message);
  }
}

async function getUserLogs(userId, limit = 100) {
  const logs = await ActivityLogs.find({ userId });
  // Sort descending by timestamp
  logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  return logs.slice(0, limit);
}

module.exports = {
  logActivity,
  getUserLogs
};
