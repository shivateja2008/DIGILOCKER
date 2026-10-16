const jwt = require('jsonwebtoken');

const VAULT_JWT_SECRET = process.env.VAULT_JWT_SECRET || 'super_secret_vault_jwt_key_2026';

function verifyVaultToken(req, res, next) {
  const vaultToken = req.headers['x-vault-token'] || (req.query && req.query.vaultToken);

  if (!vaultToken) {
    return res.status(403).json({
      success: false,
      message: 'This document or folder is in the Protected Vault. Please enter your vault password to unlock.',
      code: 'VAULT_LOCKED',
      requiresVault: true
    });
  }

  try {
    const decoded = jwt.verify(vaultToken, VAULT_JWT_SECRET);
    if (decoded.userId !== req.userId) {
      return res.status(403).json({
        success: false,
        message: 'Invalid vault token for this user account.',
        code: 'VAULT_FORBIDDEN'
      });
    }

    req.vault = {
      unlocked: true,
      vaultPassword: decoded.vaultPassword || null
    };
    next();
  } catch (err) {
    return res.status(403).json({
      success: false,
      message: 'Vault session expired or locked. Please enter your vault password again.',
      code: 'VAULT_EXPIRED',
      requiresVault: true
    });
  }
}

// Optional check: if token present, unpack it; if absent, don't fail immediately unless needed
function optionalVaultToken(req, res, next) {
  const vaultToken = req.headers['x-vault-token'] || (req.query && req.query.vaultToken);
  if (vaultToken) {
    try {
      const decoded = jwt.verify(vaultToken, VAULT_JWT_SECRET);
      if (decoded.userId === req.userId) {
        req.vault = {
          unlocked: true,
          vaultPassword: decoded.vaultPassword || null
        };
      }
    } catch {
      // Ignore optional parse errors
    }
  }
  next();
}

module.exports = {
  verifyVaultToken,
  optionalVaultToken,
  VAULT_JWT_SECRET
};
