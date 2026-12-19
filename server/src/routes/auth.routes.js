const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { authenticateToken } = require('../middleware/auth');
const { createRateLimiter, checkLoginLockout } = require('../middleware/rateLimit');

const loginIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: 'Demasiados intentos de inicio de sesión desde esta IP. Intenta más tarde.'
});

const otpIpLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 40,
  message: 'Demasiados intentos de verificación 2FA. Espera unos minutos.'
});

const resendIpLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 15,
  message: 'Has solicitado demasiados códigos de verificación. Espera unos minutos.'
});

router.post('/login', loginIpLimiter, checkLoginLockout, authController.login);
router.post('/verify-2fa', otpIpLimiter, authController.verify2FA);
router.post('/resend-2fa', resendIpLimiter, authController.resend2FA);
router.get('/me', authenticateToken, authController.getMe);
router.post('/change-password', authenticateToken, authController.changePassword);

module.exports = router;
