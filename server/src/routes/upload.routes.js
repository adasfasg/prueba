const express = require('express');
const multer = require('multer');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { authenticateToken } = require('../middleware/auth');
const { isSafeImageFile, isSafeDocumentFile, validateFileMagicBytes, safeUnlink } = require('../middleware/fileSecurity');

const router = express.Router();

const uploadsDir = path.resolve(__dirname, '../../../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, 'evidence-' + crypto.randomUUID() + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (isSafeImageFile(file)) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten imágenes (PNG, JPG, JPEG, WEBP, GIF).'));
    }
  }
});

router.post('/', authenticateToken, (req, res) => {
  upload.single('image')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Error al procesar la imagen.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No se subió ninguna imagen.' });
    }
    const ext = path.extname(req.file.originalname || '').toLowerCase();
    if (!validateFileMagicBytes(req.file.path, ext)) {
      safeUnlink(req.file.path);
      return res.status(400).json({ error: 'El archivo no coincide con una firma de imagen válida.' });
    }
    const fileUrl = `/uploads/${req.file.filename}`;
    return res.json({
      success: true,
      url: fileUrl,
      filename: req.file.filename,
      size: req.file.size
    });
  });
});

const docStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, 'referral-' + crypto.randomUUID() + ext);
  }
});

const uploadDoc = multer({
  storage: docStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (isSafeDocumentFile(file)) {
      cb(null, true);
    } else {
      cb(new Error('Formato no permitido. Sube imagen (PNG/JPG/WEBP), PDF, CSV, TXT o Excel.'));
    }
  }
});

router.post('/document', authenticateToken, (req, res) => {
  uploadDoc.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Error al procesar el archivo.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No se subió ningún archivo o captura.' });
    }
    const ext = path.extname(req.file.originalname || '').toLowerCase();
    if (!validateFileMagicBytes(req.file.path, ext)) {
      safeUnlink(req.file.path);
      return res.status(400).json({ error: 'El archivo adjunto no supera la verificación de formato seguro.' });
    }
    const fileUrl = `/uploads/${req.file.filename}`;
    return res.json({
      success: true,
      url: fileUrl,
      filename: req.file.filename,
      original_name: path.basename(req.file.originalname || ''),
      mimetype: req.file.mimetype,
      size: req.file.size
    });
  });
});

module.exports = router;
