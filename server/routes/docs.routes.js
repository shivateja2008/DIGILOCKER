const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { requireAuth } = require('../middleware/auth');
const { optionalVaultToken, verifyVaultToken } = require('../middleware/vaultAuth');
const { upload } = require('../middleware/upload');
const { Documents, Categories, UploadChunks } = require('../db');
const { logActivity } = require('../services/activityService');
const {
  CHUNKS_DIR,
  checkStorageQuota,
  saveFile,
  readFile,
  deleteFile
} = require('../services/storageService');

// Helper to determine human-readable file type
function getFileGroup(mimeType) {
  if (mimeType.includes('pdf')) return 'PDF';
  if (mimeType.includes('image')) return 'Image';
  if (mimeType.includes('word') || mimeType.includes('document')) return 'Document';
  if (mimeType.includes('video')) return 'Video';
  if (mimeType.includes('zip')) return 'Archive';
  return 'Other';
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

    if (categoryId) {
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

// 2. UPLOAD SINGLE OR MULTIPLE DOCUMENTS
router.post('/', requireAuth, optionalVaultToken, upload.array('files', 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: 'No files provided for upload' });
    }

    const { categoryId, expiryDate, nameOnDocument, title } = req.body;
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
      const customTitle = (req.files.length === 1 && title) ? title.trim() : file.originalname;

      const fileData = await saveFile({
        buffer: file.buffer,
        originalName: file.originalname,
        mimeType: file.mimetype,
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
        expiryDate: expiryDate ? new Date(expiryDate).toISOString() : null,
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
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${encodeURIComponent(doc.originalName)}"`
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

    if (title && title.trim()) updates.title = title.trim();
    if (nameOnDocument !== undefined) updates.nameOnDocument = nameOnDocument.trim();
    if (expiryDate !== undefined) updates.expiryDate = expiryDate ? new Date(expiryDate).toISOString() : null;
    if (isPinned !== undefined) updates.isPinned = !!isPinned;

    if (categoryId && categoryId !== doc.categoryId) {
      const targetCat = await Categories.findOne({ _id: categoryId, userId: req.userId });
      if (targetCat) {
        if (targetCat.isProtected && !req.vault?.unlocked) {
          return res.status(403).json({ success: false, message: 'Unlock vault before moving to a protected category', code: 'VAULT_LOCKED' });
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
    const { filename, totalSize, totalChunks, categoryId, expiryDate, nameOnDocument } = req.body;
    if (!filename || !totalSize || !totalChunks || !categoryId) {
      return res.status(400).json({ success: false, message: 'filename, totalSize, totalChunks, and categoryId are required' });
    }

    // Verify category and vault
    const category = await Categories.findOne({ _id: categoryId, userId: req.userId });
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    if (category.isProtected && !req.vault?.unlocked) {
      return res.status(403).json({ success: false, message: 'Unlock vault first', code: 'VAULT_LOCKED' });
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
      filename,
      totalSize: Number(totalSize),
      totalChunks: Number(totalChunks),
      receivedChunks: [],
      expiryDate,
      nameOnDocument,
      createdAt: new Date().toISOString()
    });

    return res.json({ success: true, uploadId });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message, code: err.code });
  }
});

// 10. RECEIVE CHUNK
router.put('/upload/:uploadId/chunk', requireAuth, upload.single('chunk'), async (req, res) => {
  try {
    const { uploadId } = req.params;
    const chunkIndex = parseInt(req.body.chunkIndex, 10);
    const session = await UploadChunks.findById(uploadId);

    if (!session || session.userId !== req.userId) {
      return res.status(404).json({ success: false, message: 'Upload session not found or expired' });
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
});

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

    const fileData = await saveFile({
      buffer: fullBuffer,
      originalName: session.filename,
      mimeType: 'application/octet-stream',
      isProtected,
      vaultPassword: req.vault?.vaultPassword || null
    });

    const docRecord = await Documents.create({
      userId: req.userId,
      categoryId: session.categoryId,
      categoryName: category?.name || 'Other',
      title: session.filename,
      originalName: fileData.originalName,
      storedFilename: fileData.storedFilename,
      mimeType: fileData.mimeType,
      fileGroup: getFileGroup(fileData.mimeType),
      size: fileData.size,
      hash: fileData.hash,
      isEncrypted: fileData.isEncrypted,
      isProtected,
      expiryDate: session.expiryDate ? new Date(session.expiryDate).toISOString() : null,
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
      details: `Completed chunked upload of "${session.filename}" (${(fileData.size / (1024 * 1024)).toFixed(1)} MB)`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.status(201).json({ success: true, document: docRecord });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
