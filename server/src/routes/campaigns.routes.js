const express = require('express');
const router = express.Router();
const campaignsController = require('../controllers/campaigns.controller');
const { authenticateToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');

// Scoped get campaigns for all authenticated roles
router.get('/', authenticateToken, campaignsController.getCampaigns);

// Create campaign: Super Admin, Director Operacional, Director de PMs, PM
router.post('/', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms', 'pm']), campaignsController.createCampaign);

// Update campaign (PM for their campaigns, Admin/Directors for any)
router.put('/:id', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms', 'pm']), campaignsController.updateCampaign);

// Delete campaign: Super Admin, Director Operacional, Director de PMs
router.delete('/:id', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms']), campaignsController.deleteCampaign);

// Assign / remove creators
router.post('/:id/creators', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms', 'pm']), campaignsController.assignCreatorToCampaign);
router.delete('/:id/creators/:creatorId', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms', 'pm']), campaignsController.removeCreatorFromCampaign);

module.exports = router;
