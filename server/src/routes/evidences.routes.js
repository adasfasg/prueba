const express = require('express');
const router = express.Router();
const evidencesController = require('../controllers/evidences.controller');
const { authenticateToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { isSafeImageFile, validateFileMagicBytes, safeUnlink } = require('../middleware/fileSecurity');
const multer = require('multer');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

// Crear la carpeta uploads si no existe
const uploadDir = path.join(__dirname, '../../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configuración segura de almacenamiento de Multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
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
      cb(new Error('Solo se permiten capturas en imagen (PNG, JPG, JPEG, WEBP, GIF).'));
    }
  }
});

function handleEvidenceUpload(req, res, next) {
  upload.single('evidence_image')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Error al procesar la imagen adjunta.' });
    }
    if (req.file) {
      const ext = path.extname(req.file.originalname || '').toLowerCase();
      if (!validateFileMagicBytes(req.file.path, ext)) {
        safeUnlink(req.file.path);
        return res.status(400).json({ error: 'El archivo adjunto no corresponde a una imagen válida.' });
      }
    }
    next();
  });
}

// Scoped evidences list & consolidated campaign-payout summaries
router.get('/', authenticateToken, evidencesController.getEvidences);
router.get('/campaign-payouts', authenticateToken, evidencesController.getCampaignPayoutSummaries);
router.post('/campaign-payout', authenticateToken, requireRole(['super_admin', 'director_ops']), evidencesController.payCampaignStreamer);

// Submit evidence (Creator & PM / Admin roles)
router.post(
  '/',
  authenticateToken,
  requireRole(['super_admin', 'director_ops', 'director_pms', 'pm', 'creator']),
  handleEvidenceUpload,
  evidencesController.createEvidence
);

// Review evidence (Approve / Reject) - Super Admin, Directores and PM
router.put('/:id/review', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms', 'pm']), evidencesController.reviewEvidence);

// Pay evidence - Only Super Admin and Director Ops
router.post('/:id/pay', authenticateToken, requireRole(['super_admin', 'director_ops']), evidencesController.payEvidence);

// Update evidence payment - Only Super Admin and Director Ops
router.put('/:id/pay', authenticateToken, requireRole(['super_admin', 'director_ops']), evidencesController.updateEvidencePayment);

// Revert/Delete evidence payment - Only Super Admin and Director Ops
router.delete('/:id/pay', authenticateToken, requireRole(['super_admin', 'director_ops']), evidencesController.revertEvidencePayment);

// Delete evidence (Admin, Directores, PM for campaign, Creator if pending/review)
router.delete('/:id', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms', 'pm', 'creator']), evidencesController.deleteEvidence);

module.exports = router;
