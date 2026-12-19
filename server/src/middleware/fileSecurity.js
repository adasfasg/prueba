const fs = require('node:fs');
const path = require('node:path');

const IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif'
]);

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

const DOC_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif',
  '.pdf', '.csv', '.txt', '.xlsx', '.xls'
]);

const DOC_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'application/octet-stream' // some browsers send generic octet-stream for csv/xlsx
]);

function isSafeImageFile(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();
  return IMAGE_EXTENSIONS.has(ext) && IMAGE_MIME_TYPES.has(mime);
}

function isSafeDocumentFile(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();
  // Never allow active/executable/HTML/SVG files regardless of MIME
  if (!DOC_EXTENSIONS.has(ext)) return false;
  if (IMAGE_EXTENSIONS.has(ext)) {
    return IMAGE_MIME_TYPES.has(mime);
  }
  return DOC_MIME_TYPES.has(mime);
}

function readHeaderBytes(filePath, length = 12) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(length);
    const bytesRead = fs.readSync(fd, buf, 0, length, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
}

function validateFileMagicBytes(filePath, ext) {
  try {
    const buf = readHeaderBytes(filePath, 16);
    if (buf.length < 4) return false;
    const lowerExt = String(ext || '').toLowerCase();

    if (lowerExt === '.png') {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    if (lowerExt === '.jpg' || lowerExt === '.jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (lowerExt === '.gif') {
      return buf.subarray(0, 4).toString('ascii') === 'GIF8';
    }
    if (lowerExt === '.webp') {
      return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
    }
    if (lowerExt === '.pdf') {
      return buf.subarray(0, 5).toString('ascii') === '%PDF-';
    }
    if (lowerExt === '.xlsx') {
      // ZIP header PK..
      return buf[0] === 0x50 && buf[1] === 0x4b;
    }
    if (lowerExt === '.xls') {
      // OLE Compound File header
      return buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
    }
    if (lowerExt === '.csv' || lowerExt === '.txt') {
      // Ensure not an HTML/script payload disguised as csv/txt
      const textSample = buf.toString('utf8').trimStart().toLowerCase();
      if (textSample.startsWith('<!doctype') || textSample.startsWith('<html') || textSample.startsWith('<script') || textSample.startsWith('<svg')) {
        return false;
      }
      return true;
    }
    return false;
  } catch (e) {
    return false;
  }
}

function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (e) {
    // ignore cleanup failure
  }
}

module.exports = {
  IMAGE_EXTENSIONS,
  DOC_EXTENSIONS,
  isSafeImageFile,
  isSafeDocumentFile,
  validateFileMagicBytes,
  safeUnlink
};
