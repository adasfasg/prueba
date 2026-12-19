const express = require('express');
const router = express.Router();
const referralsController = require('../controllers/referrals.controller');
const { authenticateToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');

router.get('/', authenticateToken, referralsController.getReferralReports);
router.get('/ranking', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms', 'director_creators']), referralsController.getReferralRanking);
router.post('/', authenticateToken, requireRole(['creator']), referralsController.submitReferralReport);
router.put('/:id/verify', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms', 'pm']), referralsController.verifyReferralReport);

module.exports = router;
