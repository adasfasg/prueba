const express = require('express');
const router = express.Router();
const serversController = require('../controllers/servers.controller');
const { authenticateToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');

// All authenticated roles can access their scoped server views
router.get('/', authenticateToken, serversController.getServers);

// Creation and management: Super Admin, Director Operacional y Director de PMs
router.post('/', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms']), serversController.createServer);
router.put('/:id', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms']), serversController.updateServer);

// Suspender / Reactivar o Eliminar Servidor: Super Admin y Director de PMs
router.put('/:id/status', authenticateToken, requireRole(['super_admin', 'director_pms']), serversController.toggleServerStatus);
router.delete('/:id', authenticateToken, requireRole(['super_admin', 'director_pms']), serversController.deleteServer);

// Assign PM to server
router.post('/:id/pms', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms']), serversController.assignPmToServer);
router.delete('/:id/pms/:pmId', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms']), serversController.removePmFromServer);

// Assign creator to server
router.post('/:id/creators', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms']), serversController.assignCreatorToServer);
router.delete('/:id/creators/:creatorId', authenticateToken, requireRole(['super_admin', 'director_ops', 'director_pms']), serversController.removeCreatorFromServer);

module.exports = router;
