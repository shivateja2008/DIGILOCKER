const multer = require('multer');

const MAX_FILE_MB = parseInt(process.env.MAX_FILE_MB || '50', 10);
const MAX_BYTES = MAX_FILE_MB * 1024 * 1024;

const ALLOWED_MIME_TYPES = [
  // PDFs
  'application/pdf',
  // Images
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  // Documents
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  // Archives & Videos for projects
  'application/zip',
  'application/x-zip-compressed',
  'video/mp4',
  'video/quicktime'
];

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const error = new Error(`Unsupported file type: ${file.mimetype}. Allowed types: PDF, JPG, PNG, DOCX, ZIP, MP4.`);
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

module.exports = {
  upload,
  MAX_FILE_MB,
  MAX_BYTES,
  ALLOWED_MIME_TYPES
};
