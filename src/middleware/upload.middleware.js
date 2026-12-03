const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const env = require('../config/env');

const uploadRoot = path.resolve(process.cwd(), env.uploadDir);
const tempUploadDir = path.join(uploadRoot, 'tmp');

fs.mkdirSync(tempUploadDir, { recursive: true });

const allowedExtensions = new Set(['.xlsx', '.xls', '.csv']);

const allowedMimeTypes = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/csv',
  'text/csv',
  'text/plain',
  'application/octet-stream'
]);

const storage = multer.diskStorage({
  destination(req, file, callback) {
    callback(null, tempUploadDir);
  },
  filename(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${crypto.randomUUID()}${extension}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: env.importMaxFileSizeBytes,
    files: 1,
    fields: 10
  },
  fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();

    if (!allowedExtensions.has(extension)) {
      const error = new Error('Only .xlsx, .xls, and .csv files are allowed');
      error.statusCode = 400;
      error.code = 'INVALID_FILE_TYPE';
      callback(error);
      return;
    }

    if (!allowedMimeTypes.has(file.mimetype)) {
      const error = new Error('Uploaded file has an unsupported MIME type');
      error.statusCode = 400;
      error.code = 'INVALID_FILE_MIME_TYPE';
      callback(error);
      return;
    }

    callback(null, true);
  }
});

function normalizeMulterError(error) {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      error.statusCode = 413;
      error.code = 'FILE_TOO_LARGE';
      error.message = `File exceeds the ${env.importMaxFileSizeBytes} byte limit`;
      return error;
    }

    error.statusCode = 400;
    error.code = error.code || 'UPLOAD_ERROR';
    return error;
  }

  return error;
}

function uploadPolicyFile(req, res, next) {
  upload.single('file')(req, res, (error) => {
    if (error) {
      next(normalizeMulterError(error));
      return;
    }

    next();
  });
}

module.exports = {
  uploadPolicyFile,
  tempUploadDir
};
