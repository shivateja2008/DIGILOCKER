const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { requireAuth } = require('../middleware/auth');
const { optionalVaultToken, verifyVaultToken } = require('../middleware/vaultAuth');
const { upload, chunkUpload } = require('../middleware/upload');
const { Documents, Categories, UploadChunks } = require('../db');
const { logActivity } = require('../services/activityService');
const {
  CHUNKS_DIR,
  checkStorageQuota,
  saveFile,
  readFile,
  deleteFile,
  reencryptStoredFile
} = require('../services/storageService');
const { calculateHash } = require('../services/cryptoService');

// Helper to determine human-readable file type
function getFileGroup(mimeType) {
  if (mimeType.includes('pdf')) return 'PDF';
  if (mimeType.includes('image')) return 'Image';
  if (mimeType.includes('word') || mimeType.includes('document')) return 'Document';
  if (mimeType.includes('video')) return 'Video';
  if (mimeType.includes('zip')) return 'Archive';
  return 'Other';
}

function getBaseDocTitle(title) {
  if (!title) return '';
  return title.trim().replace(/\.[a-zA-Z0-9]{1,6}$/, '').trim().toLowerCase();
}

function resolveMimeType(mimeType, filename) {
  if (mimeType && mimeType !== 'application/octet-stream') return mimeType;
  const ext = path.extname(filename || '').toLowerCase();
  const map = {
    '.pdf': 'application/pdf',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.txt': 'text/plain',
    '.zip': 'application/zip',
    '.mp4': 'video/mp4',
    '.mov': 'video/quicktime'
  };
  return map[ext] || mimeType || 'application/octet-stream';
}

function parseExpiryDate(expiryDate) {
  if (!expiryDate) return null;
  const parsed = new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) {
    const err = new Error('Invalid expiry date format');
    err.status = 400;
    throw err;
  }
  return parsed.toISOString();
}

// 1. GET ALL DOCUMENTS (With search, filter, trash, vault protection)
router.get('/', requireAuth, optionalVaultToken, async (req, res) => {
  try {
    const { categoryId, search, trash, pinned } = req.query;
    const isVaultUnlocked = !!req.vault?.unlocked;

    // Fetch user categories to identify protected ones
    const userCategories = await Categories.find({ userId: req.userId });
    const protectedCategoryIds = userCategories.filter(c => c.isProtected).map(c => c._id);

    // Build query
    const query = { userId: req.userId };
    if (trash === 'true') {
      query.isTrash = true;
    } else {
      query.isTrash = { $ne: true };
    }

    if (categoryId && categoryId !== 'all') {
      query.categoryId = categoryId;
    }

    if (pinned === 'true') {
      query.isPinned = true;
    }

    let docs = await Documents.find(query);

    // Filter by search title if supplied
    if (search && search.trim()) {
      const s = search.trim().toLowerCase();
      docs = docs.filter(d => (d.title || d.originalName || '').toLowerCase().includes(s));
    }

    // Server-side security: if category or file is protected and vault is NOT unlocked:
    // If viewing specific protected category, indicate locked status.
    // If viewing "All documents", omit vault files or mark them as locked previews.
    const enriched = docs.map(doc => {
      const isDocProtected = doc.isProtected || protectedCategoryIds.includes(doc.categoryId);
      const isLockedForUser = isDocProtected && !isVaultUnlocked;

      return {
        ...doc,
        isLocked: isLockedForUser,
        // Omit internal sensitive metadata if locked
        storedFilename: isLockedForUser ? undefined : doc.storedFilename
      };
    });

    // Sort: pinned first, then newest
    enriched.sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    return res.json({ success: true, documents: enriched, isVaultUnlocked });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Helper to generate a unique title across the user's documents so different files never save with identical names
async function getUniqueDocTitle(userId, baseTitle, excludeDocId = null) {
  const existingDocs = await Documents.find({
    userId,
    isTrash: { $ne: true }
  });
  const existingTitles = new Set(
    existingDocs
      .filter(d => !excludeDocId || d._id !== excludeDocId)
      .map(d => (d.title || '').trim().toLowerCase())
  );

  const trimmedBase = (baseTitle || 'Document').trim();
  if (!existingTitles.has(trimmedBase.toLowerCase())) {
    return trimmedBase;
  }

  // Parse name and extension
  const ext = path.extname(trimmedBase);
  const nameWithoutExt = ext ? path.basename(trimmedBase, ext) : trimmedBase;

  let counter = 1;
  let candidate = ext ? `${nameWithoutExt} (${counter})${ext}` : `${nameWithoutExt} (${counter})`;
  while (existingTitles.has(candidate.toLowerCase())) {
    counter++;
    candidate = ext ? `${nameWithoutExt} (${counter})${ext}` : `${nameWithoutExt} (${counter})`;
  }

  return candidate;
}

// 2. UPLOAD SINGLE OR MULTIPLE DOCUMENTS
router.post('/', requireAuth, optionalVaultToken, upload.array('files', 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: 'No files provided for upload' });
    }

    const { categoryId, expiryDate, nameOnDocument, title, titles } = req.body;
    if (!categoryId) {
      return res.status(400).json({ success: false, message: 'Document category is required' });
    }

    // Verify category exists and check if protected
    const category = await Categories.findOne({ _id: categoryId, userId: req.userId });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Selected category does not exist' });
    }

    // If uploading to protected category, verify vault is unlocked
    if (category.isProtected && !req.vault?.unlocked) {
      return res.status(403).json({
        success: false,
        message: 'Cannot upload to Protected Vault while it is locked. Please unlock the vault first.',
        code: 'VAULT_LOCKED'
      });
    }

    // Check total incoming size against storage quota
    const totalIncomingBytes = req.files.reduce((acc, f) => acc + f.size, 0);
    await checkStorageQuota(req.userId, totalIncomingBytes);

    const savedDocs = [];

    for (let i = 0; i < req.files.length; i++) {
      const file = req.files[i];

      let rawTitle = file.originalname;
      if (Array.isArray(titles) && titles[i] && titles[i].trim()) {
        rawTitle = titles[i].trim();
      } else if (title && title.trim()) {
        rawTitle = req.files.length === 1 ? title.trim() : `${title.trim()} (${i + 1})`;
      }

      const fileHash = calculateHash(file.buffer);

      // 1. Strict duplicate content check across ALL folders
      const existingHashDoc = await Documents.findOne({
        userId: req.userId,
        hash: fileHash,
        isTrash: { $ne: true }
      });

      if (existingHashDoc) {
        return res.status(409).json({
          success: false,
          message: `This file is already uploaded in the "${existingHashDoc.categoryName}" folder as "${existingHashDoc.title}". Duplicate files cannot be created.`,
          code: 'DUPLICATE_FILE'
        });
      }

      // 2. Strict duplicate title/name check across ALL folders
      const allActiveDocs = await Documents.find({
        userId: req.userId,
        isTrash: { $ne: true }
      });

      const normalizedTitle = rawTitle.trim().toLowerCase();
      const baseRawTitle = getBaseDocTitle(rawTitle);
      const duplicateTitleDoc = allActiveDocs.find(d => {
        const dNorm = (d.title || '').trim().toLowerCase();
        const dBase = getBaseDocTitle(d.title);
        return dNorm === normalizedTitle || (baseRawTitle && dBase === baseRawTitle);
      });

      if (duplicateTitleDoc) {
        return res.status(409).json({
          success: false,
          message: `A document named "${duplicateTitleDoc.title}" already exists in the "${duplicateTitleDoc.categoryName}" folder. Duplicate document names are not allowed across folders.`,
          code: 'DUPLICATE_TITLE'
        });
      }

      const customTitle = rawTitle.trim();

      const resolvedMimeType = resolveMimeType(file.mimetype, file.originalname);
      const parsedExpiry = parseExpiryDate(expiryDate);

      const fileData = await saveFile({
        buffer: file.buffer,
        originalName: file.originalname,
        mimeType: resolvedMimeType,
        isProtected: category.isProtected,
        vaultPassword: req.vault?.vaultPassword || null
      });

      const docRecord = await Documents.create({
        userId: req.userId,
        categoryId: category._id,
        categoryName: category.name,
        title: customTitle,
        originalName: fileData.originalName,
        storedFilename: fileData.storedFilename,
        mimeType: fileData.mimeType,
        fileGroup: getFileGroup(fileData.mimeType),
        size: fileData.size,
        hash: fileData.hash,
        isEncrypted: fileData.isEncrypted,
        isProtected: category.isProtected,
        expiryDate: parsedExpiry,
        nameOnDocument: nameOnDocument ? nameOnDocument.trim() : '',
        isPinned: false,
        isTrash: false,
        version: 1
      });

      savedDocs.push(docRecord);

      await logActivity({
        userId: req.userId,
        action: 'upload',
        details: `Uploaded document "${customTitle}" (${(fileData.size / 1024).toFixed(1)} KB) to ${category.name}`,
        ip: req.ip,
        userAgent: req.headers['user-agent']
      });
    }

    return res.status(201).json({
      success: true,
      message: `Successfully uploaded ${savedDocs.length} document(s)`,
      documents: savedDocs
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      success: false,
      message: err.message || 'File upload error',
      code: err.code
    });
  }
});

// 3. GET SINGLE DOCUMENT METADATA
router.get('/:id', requireAuth, optionalVaultToken, async (req, res) => {
  try {
    const doc = await Documents.findOne({ _id: req.params.id, userId: req.userId });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    const isLocked = doc.isProtected && !req.vault?.unlocked;
    return res.json({
      success: true,
      document: {
        ...doc,
        isLocked,
        storedFilename: isLocked ? undefined : doc.storedFilename
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 4. STREAM / DOWNLOAD FILE (Strict ownership and Vault check)
router.get('/:id/file', requireAuth, optionalVaultToken, async (req, res) => {
  try {
    const doc = await Documents.findOne({ _id: req.params.id, userId: req.userId });
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }

    // Enforce Vault lock on server
    if (doc.isProtected && !req.vault?.unlocked) {
      return res.status(403).json({
        success: false,
        message: 'This document is in the Protected Vault. Unlock your vault to view or download.',
        code: 'VAULT_LOCKED'
      });
    }

    const fileBuffer = await readFile(
      doc.storedFilename,
      doc.isEncrypted,
      req.vault?.vaultPassword || null
    );

    const isDownload = req.query.download === 'true';
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    const safeFilename = (doc.originalName || doc.title || 'document').replace(/["\r\n]/g, '_');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${safeFilename}"; filename*=UTF-8''${encodeURIComponent(doc.originalName || doc.title || 'document')}`
    );
    res.setHeader('Content-Length', fileBuffer.length);

    await logActivity({
      userId: req.userId,
      action: isDownload ? 'download' : 'view',
      details: `${isDownload ? 'Downloaded' : 'Viewed'} document "${doc.title}"`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.end(fileBuffer);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Error streaming file' });
  }
});

// 5. UPDATE DOCUMENT (Title, Category, Expiry, Name on doc, Pin)
router.put('/:id', requireAuth, optionalVaultToken, async (req, res) => {
  try {
    const doc = await Documents.findOne({ _id: req.params.id, userId: req.userId });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    if (doc.isProtected && !req.vault?.unlocked) {
      return res.status(403).json({ success: false, message: 'Unlock vault to modify this document', code: 'VAULT_LOCKED' });
    }

    const { title, categoryId, expiryDate, nameOnDocument, isPinned } = req.body;
    const updates = {};

    if (title && title.trim()) {
      const cleanTitle = title.trim();
      const normalizedTitle = cleanTitle.toLowerCase();
      const baseTitle = getBaseDocTitle(cleanTitle);
      const allActiveDocs = await Documents.find({
        userId: req.userId,
        isTrash: { $ne: true }
      });
      const duplicateDoc = allActiveDocs.find(d => {
        if (d._id === doc._id) return false;
        const dNorm = (d.title || '').trim().toLowerCase();
        const dBase = getBaseDocTitle(d.title);
        return dNorm === normalizedTitle || (baseTitle && dBase === baseTitle);
      });
      if (duplicateDoc) {
        return res.status(409).json({
          success: false,
          message: `A document named "${duplicateDoc.title}" already exists in the "${duplicateDoc.categoryName}" folder. Duplicate document names are not allowed across folders.`,
          code: 'DUPLICATE_TITLE'
        });
      }
      updates.title = cleanTitle;
    }
    if (nameOnDocument !== undefined) updates.nameOnDocument = nameOnDocument.trim();
    if (expiryDate !== undefined) updates.expiryDate = parseExpiryDate(expiryDate);
    if (isPinned !== undefined) updates.isPinned = !!isPinned;

    if (categoryId && categoryId !== doc.categoryId) {
      const targetCat = await Categories.findOne({ _id: categoryId, userId: req.userId });
      if (targetCat) {
        if (targetCat.isProtected && !req.vault?.unlocked) {
          return res.status(403).json({ success: false, message: 'Unlock vault before moving to a protected category', code: 'VAULT_LOCKED' });
        }
        if (doc.storedFilename && !!doc.isEncrypted !== !!targetCat.isProtected && req.vault?.vaultPassword) {
          await reencryptStoredFile(doc.storedFilename, {
            fromEncrypted: !!doc.isEncrypted,
            fromPassword: req.vault.vaultPassword,
            toEncrypted: !!targetCat.isProtected,
            toPassword: targetCat.isProtected ? req.vault.vaultPassword : null
          });
          updates.isEncrypted = !!targetCat.isProtected;
        }
        updates.categoryId = targetCat._id;
        updates.categoryName = targetCat.name;
        updates.isProtected = targetCat.isProtected;
      }
    }

    const updated = await Documents.findByIdAndUpdate(doc._id, updates);

    return res.json({ success: true, message: 'Document updated', document: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 6. MOVE TO TRASH
router.put('/:id/trash', requireAuth, optionalVaultToken, async (req, res) => {
  try {
    const doc = await Documents.findOne({ _id: req.params.id, userId: req.userId });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    if (doc.isProtected && !req.vault?.unlocked) {
      return res.status(403).json({ success: false, message: 'Unlock vault to delete this document', code: 'VAULT_LOCKED' });
    }

    await Documents.findByIdAndUpdate(doc._id, {
      isTrash: true,
      trashedAt: new Date().toISOString()
    });

    await logActivity({
      userId: req.userId,
      action: 'delete',
      details: `Moved document "${doc.title}" to Trash`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({ success: true, message: 'Document moved to Trash' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 7. RESTORE FROM TRASH
router.put('/:id/restore', requireAuth, async (req, res) => {
  try {
    const doc = await Documents.findOne({ _id: req.params.id, userId: req.userId });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found in Trash' });

    const allActiveDocs = await Documents.find({
      userId: req.userId,
      isTrash: { $ne: true }
    });
    const docNorm = (doc.title || '').trim().toLowerCase();
    const docBase = getBaseDocTitle(doc.title);
    const conflict = allActiveDocs.find(d => {
      if (d._id === doc._id) return false;
      if (doc.hash && d.hash === doc.hash) return true;
      const dNorm = (d.title || '').trim().toLowerCase();
      const dBase = getBaseDocTitle(d.title);
      return dNorm === docNorm || (docBase && dBase === docBase);
    });
    if (conflict) {
      return res.status(409).json({
        success: false,
        message: `Cannot restore because "${conflict.title}" already exists in "${conflict.categoryName}". Rename or delete the existing file first.`
      });
    }

    await Documents.findByIdAndUpdate(doc._id, {
      isTrash: false,
      trashedAt: null
    });

    await logActivity({
      userId: req.userId,
      action: 'restore',
      details: `Restored document "${doc.title}" from Trash`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({ success: true, message: 'Document restored successfully' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 8. PERMANENT DELETE
router.delete('/:id', requireAuth, optionalVaultToken, async (req, res) => {
  try {
    const doc = await Documents.findOne({ _id: req.params.id, userId: req.userId });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    if (doc.isProtected && !req.vault?.unlocked) {
      return res.status(403).json({ success: false, message: 'Unlock vault to permanently delete this document', code: 'VAULT_LOCKED' });
    }

    if (doc.storedFilename) {
      await deleteFile(doc.storedFilename);
    }

    await Documents.findByIdAndDelete(doc._id);

    await logActivity({
      userId: req.userId,
      action: 'permanent_delete',
      details: `Permanently deleted document "${doc.title}"`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({ success: true, message: 'Document permanently deleted' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ----------------------------------------------------
// CHUNKED RESUMABLE UPLOADS (> 10 MB support)
// ----------------------------------------------------

// 9. INIT CHUNKED UPLOAD
router.post('/upload/init', requireAuth, optionalVaultToken, async (req, res) => {
  try {
    const { title, filename, originalName, mimeType, totalSize, totalChunks, categoryId, expiryDate, nameOnDocument } = req.body;
    const docTitle = (title || filename || '').trim();
    const origFilename = (originalName || filename || docTitle).trim();
    if (!docTitle || !totalSize || !totalChunks || !categoryId) {
      return res.status(400).json({ success: false, message: 'filename/title, totalSize, totalChunks, and categoryId are required' });
    }

    const parsedExpiry = parseExpiryDate(expiryDate);

    // Verify category and vault
    const category = await Categories.findOne({ _id: categoryId, userId: req.userId });
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    if (category.isProtected && !req.vault?.unlocked) {
      return res.status(403).json({ success: false, message: 'Unlock vault first', code: 'VAULT_LOCKED' });
    }

    // Check if title already exists across ALL folders
    const allActiveDocs = await Documents.find({
      userId: req.userId,
      isTrash: { $ne: true }
    });
    const normalizedFilename = docTitle.toLowerCase();
    const baseFilename = getBaseDocTitle(docTitle);
    const duplicateTitleDoc = allActiveDocs.find(d => {
      const dNorm = (d.title || '').trim().toLowerCase();
      const dBase = getBaseDocTitle(d.title);
      return dNorm === normalizedFilename || (baseFilename && dBase === baseFilename);
    });
    if (duplicateTitleDoc) {
      return res.status(409).json({
        success: false,
        message: `A document named "${duplicateTitleDoc.title}" already exists in the "${duplicateTitleDoc.categoryName}" folder. Duplicate document names are not allowed across folders.`,
        code: 'DUPLICATE_TITLE'
      });
    }

    // Quota validation
    await checkStorageQuota(req.userId, Number(totalSize));

    const uploadId = uuidv4();
    const sessionDir = path.join(CHUNKS_DIR, uploadId);
    fs.mkdirSync(sessionDir, { recursive: true });

    await UploadChunks.create({
      _id: uploadId,
      userId: req.userId,
      categoryId,
      title: docTitle,
      filename: origFilename,
      originalName: origFilename,
      mimeType: resolveMimeType(mimeType, origFilename),
      totalSize: Number(totalSize),
      totalChunks: Number(totalChunks),
      receivedChunks: [],
      expiryDate: parsedExpiry,
      nameOnDocument,
      createdAt: new Date().toISOString()
    });

    return res.json({ success: true, uploadId });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message, code: err.code });
  }
});

// 10. RECEIVE CHUNK (Supports both POST and PUT)
async function handleChunkReceive(req, res) {
  try {
    const { uploadId } = req.params;
    const chunkIndex = parseInt(req.body.chunkIndex, 10);
    const session = await UploadChunks.findById(uploadId);

    if (!session || session.userId !== req.userId) {
      return res.status(404).json({ success: false, message: 'Upload session not found or expired' });
    }

    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= session.totalChunks) {
      return res.status(400).json({ success: false, message: 'Invalid chunkIndex' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Chunk file payload missing' });
    }

    const chunkPath = path.join(CHUNKS_DIR, uploadId, `part_${chunkIndex}`);
    fs.writeFileSync(chunkPath, req.file.buffer);

    const received = session.receivedChunks || [];
    if (!received.includes(chunkIndex)) received.push(chunkIndex);

    await UploadChunks.findByIdAndUpdate(uploadId, { receivedChunks: received });

    return res.json({
      success: true,
      message: `Chunk ${chunkIndex} received`,
      receivedChunks: received.length,
      totalChunks: session.totalChunks
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

router.post('/upload/:uploadId/chunk', requireAuth, chunkUpload.single('chunk'), handleChunkReceive);
router.put('/upload/:uploadId/chunk', requireAuth, chunkUpload.single('chunk'), handleChunkReceive);

// 11. COMPLETE CHUNKED UPLOAD
router.post('/upload/:uploadId/complete', requireAuth, optionalVaultToken, async (req, res) => {
  try {
    const { uploadId } = req.params;
    const session = await UploadChunks.findById(uploadId);

    if (!session || session.userId !== req.userId) {
      return res.status(404).json({ success: false, message: 'Upload session not found' });
    }

    const category = await Categories.findOne({ _id: session.categoryId, userId: req.userId });
    const isProtected = category ? category.isProtected : false;

    if (isProtected && !req.vault?.unlocked) {
      return res.status(403).json({
        success: false,
        message: 'Cannot complete upload to Protected Vault while it is locked.',
        code: 'VAULT_LOCKED'
      });
    }

    // Assemble parts
    const sessionDir = path.join(CHUNKS_DIR, uploadId);
    const buffers = [];

    for (let i = 0; i < session.totalChunks; i++) {
      const partPath = path.join(sessionDir, `part_${i}`);
      if (!fs.existsSync(partPath)) {
        return res.status(400).json({ success: false, message: `Missing chunk ${i}. Upload incomplete.` });
      }
      buffers.push(fs.readFileSync(partPath));
    }

    const fullBuffer = Buffer.concat(buffers);
    const fileHash = calculateHash(fullBuffer);

    // Check if document with identical hash already exists anywhere in locker
    const existingDoc = await Documents.findOne({
      userId: req.userId,
      hash: fileHash,
      isTrash: { $ne: true }
    });

    if (existingDoc) {
      try {
        fs.rmSync(sessionDir, { recursive: true, force: true });
        await UploadChunks.findByIdAndDelete(uploadId);
      } catch (cleanupErr) {
        console.warn('[ChunkCleanup] Failed to remove chunks:', cleanupErr.message);
      }
      return res.status(409).json({
        success: false,
        message: `This file is already uploaded in the "${existingDoc.categoryName}" folder as "${existingDoc.title}". Duplicate files cannot be created.`,
        code: 'DUPLICATE_FILE'
      });
    }

    // Check if title already exists across ALL folders
    const uniqueTitle = (session.title || session.filename).trim();
    const allActiveDocs = await Documents.find({
      userId: req.userId,
      isTrash: { $ne: true }
    });
    const normalizedTitle = uniqueTitle.toLowerCase();
    const baseTitle = getBaseDocTitle(uniqueTitle);
    const duplicateTitleDoc = allActiveDocs.find(d => {
      const dNorm = (d.title || '').trim().toLowerCase();
      const dBase = getBaseDocTitle(d.title);
      return dNorm === normalizedTitle || (baseTitle && dBase === baseTitle);
    });

    if (duplicateTitleDoc) {
      try {
        fs.rmSync(sessionDir, { recursive: true, force: true });
        await UploadChunks.findByIdAndDelete(uploadId);
      } catch (cleanupErr) {
        console.warn('[ChunkCleanup] Failed to remove chunks:', cleanupErr.message);
      }
      return res.status(409).json({
        success: false,
        message: `A document named "${uniqueTitle}" already exists in the "${duplicateTitleDoc.categoryName}" folder. Duplicate document names are not allowed across folders.`,
        code: 'DUPLICATE_TITLE'
      });
    }

    const origName = session.originalName || session.filename;
    const resolvedMime = resolveMimeType(session.mimeType, origName);

    const fileData = await saveFile({
      buffer: fullBuffer,
      originalName: origName,
      mimeType: resolvedMime,
      isProtected,
      vaultPassword: req.vault?.vaultPassword || null
    });

    const docRecord = await Documents.create({
      userId: req.userId,
      categoryId: session.categoryId,
      categoryName: category?.name || 'Other',
      title: uniqueTitle,
      originalName: fileData.originalName,
      storedFilename: fileData.storedFilename,
      mimeType: fileData.mimeType,
      fileGroup: getFileGroup(fileData.mimeType),
      size: fileData.size,
      hash: fileData.hash,
      isEncrypted: fileData.isEncrypted,
      isProtected,
      expiryDate: parseExpiryDate(session.expiryDate),
      nameOnDocument: session.nameOnDocument || '',
      isPinned: false,
      isTrash: false,
      version: 1
    });

    // Clean up temporary chunks directory
    try {
      fs.rmSync(sessionDir, { recursive: true, force: true });
      await UploadChunks.findByIdAndDelete(uploadId);
    } catch (cleanupErr) {
      console.warn('[ChunkCleanup] Failed to remove chunks:', cleanupErr.message);
    }

    await logActivity({
      userId: req.userId,
      action: 'upload',
      details: `Completed chunked upload of "${uniqueTitle}" (${(fileData.size / (1024 * 1024)).toFixed(1)} MB)`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.status(201).json({ success: true, document: docRecord });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

module.exports = router;
