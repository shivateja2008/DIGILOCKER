const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { calculateHash, encryptVaultBuffer, decryptVaultBuffer } = require('./cryptoService');
const { Documents, Users } = require('../db');
const plansConfig = require('../config/plans.config.json');

const UPLOADS_DIR = path.join(__dirname, '..', '..', 'uploads');
const CHUNKS_DIR = path.join(UPLOADS_DIR, 'chunks');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
if (!fs.existsSync(CHUNKS_DIR)) {
  fs.mkdirSync(CHUNKS_DIR, { recursive: true });
}

function sanitizeFilename(originalName) {
  return originalName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .substring(0, 100);
}

function getUserQuotaBytes(user) {
  const planId = user.plan || 'free';
  const plan = plansConfig.plans.find(p => p.id === planId);
  return plan ? plan.storageBytes : 1073741824; // 1 GB fallback
}

async function getUserUsedStorage(userId) {
  const docs = await Documents.find({ userId });
  return docs.reduce((total, doc) => total + (doc.size || 0), 0);
}

async function checkStorageQuota(userId, incomingSizeBytes) {
  const user = await Users.findById(userId);
  if (!user) throw new Error('User not found');

  const maxBytes = getUserQuotaBytes(user);
  const usedBytes = await getUserUsedStorage(userId);

  if (usedBytes + incomingSizeBytes > maxBytes) {
    const freeBytes = Math.max(0, maxBytes - usedBytes);
    const freeMB = (freeBytes / (1024 * 1024)).toFixed(1);
    const incomingMB = (incomingSizeBytes / (1024 * 1024)).toFixed(1);
    const error = new Error(`Storage quota exceeded. Free space: ${freeMB} MB, File size: ${incomingMB} MB. Please upgrade your plan or free up space.`);
    error.status = 403;
    error.code = 'QUOTA_EXCEEDED';
    error.freeBytes = freeBytes;
    error.maxBytes = maxBytes;
    error.usedBytes = usedBytes;
    throw error;
  }

  return { usedBytes, maxBytes, availableBytes: maxBytes - usedBytes };
}

async function saveFile({ buffer, originalName, mimeType, isProtected = false, vaultPassword = null }) {
  const hash = calculateHash(buffer);
  const ext = path.extname(originalName).toLowerCase();
  const safeName = sanitizeFilename(originalName);
  const storedFilename = `${uuidv4()}${ext}`;
  const filePath = path.join(UPLOADS_DIR, storedFilename);

  let finalBuffer = buffer;
  let isEncrypted = false;

  if (isProtected && vaultPassword) {
    finalBuffer = encryptVaultBuffer(buffer, vaultPassword);
    isEncrypted = true;
  }

  fs.writeFileSync(filePath, finalBuffer);

  return {
    storedFilename,
    originalName: safeName,
    mimeType,
    size: buffer.length,
    hash,
    isEncrypted
  };
}

async function readFile(storedFilename, isEncrypted = false, vaultPassword = null) {
  const filePath = path.join(UPLOADS_DIR, storedFilename);
  if (!fs.existsSync(filePath)) {
    throw new Error('File not found on storage disk.');
  }

  const fileBuffer = fs.readFileSync(filePath);

  if (isEncrypted) {
    if (!vaultPassword) {
      throw new Error('Vault password required to decrypt file.');
    }
    return decryptVaultBuffer(fileBuffer, vaultPassword);
  }

  return fileBuffer;
}

async function deleteFile(storedFilename) {
  try {
    const filePath = path.join(UPLOADS_DIR, storedFilename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    console.warn(`[Storage] Failed to delete file ${storedFilename}:`, err.message);
  }
}

async function reencryptStoredFile(storedFilename, { fromEncrypted, fromPassword, toEncrypted, toPassword }) {
  const plainBuffer = await readFile(storedFilename, fromEncrypted, fromPassword);
  const targetPath = path.join(UPLOADS_DIR, storedFilename);
  const outBuffer = toEncrypted ? encryptVaultBuffer(plainBuffer, toPassword) : plainBuffer;
  fs.writeFileSync(targetPath, outBuffer);
  return !!toEncrypted;
}

module.exports = {
  UPLOADS_DIR,
  CHUNKS_DIR,
  sanitizeFilename,
  getUserQuotaBytes,
  getUserUsedStorage,
  checkStorageQuota,
  saveFile,
  readFile,
  deleteFile,
  reencryptStoredFile
};
