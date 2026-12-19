const express = require('express');
const router = express.Router();
const publicController = require('../controllers/public.controller');
const { createRateLimiter } = require('../middleware/rateLimit');

const contactLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Has enviado demasiados mensajes de contacto. Intenta nuevamente en unos minutos.'
});

// Public creator catalog - strictly sanitized, no private rates
router.get('/creators', publicController.getPublicCreators);
router.get('/stats', publicController.getPublicStats);
router.post('/contact', contactLimiter, publicController.submitContact);

module.exports = router;
