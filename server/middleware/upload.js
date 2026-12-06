const path = require('path');
const multer = require('multer');

const MAX_FILE_MB = parseInt(process.env.MAX_FILE_MB || '50', 10);
const MAX_BYTES = MAX_FILE_MB * 1024 * 1024;

const ALLOWED_MIME_TYPES = [
  // PDFs
  'application/pdf',
  // Images
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/x-png',
  'image/webp',
  // Documents
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  // Archives & Videos for projects
  'application/zip',
  'application/x-zip-compressed',
  'application/x-zip',
  'video/mp4',
  'video/quicktime'
];

const ALLOWED_EXTENSIONS = [
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.doc',
  '.docx',
  '.txt',
  '.zip',
  '.mp4',
  '.mov'
];

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isAllowedMime = ALLOWED_MIME_TYPES.includes(file.mimetype);
  const isGenericMimeWithAllowedExt =
    (!file.mimetype || file.mimetype === 'application/octet-stream') &&
    ALLOWED_EXTENSIONS.includes(ext);

  if (isAllowedMime || isGenericMimeWithAllowedExt) {
    cb(null, true);
  } else {
    const error = new Error(`Unsupported file type: ${file.mimetype || ext || 'unknown'}. Allowed types: PDF, JPG, PNG, WEBP, DOC, DOCX, TXT, ZIP, MP4, MOV.`);
    error.status = 400;
    error.code = 'INVALID_FILE_TYPE';
    cb(error, false);
  }
};

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_BYTES
  },
  fileFilter
});

// Separate multer instance for raw binary chunks (application/octet-stream)
const chunkUpload = multer({
  storage,
  limits: {
    fileSize: 15 * 1024 * 1024 // 15 MB per chunk max
  }
});

module.exports = {
  upload,
  chunkUpload,
  MAX_FILE_MB,
  MAX_BYTES,
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS
};
