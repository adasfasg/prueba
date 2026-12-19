const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../db');
const { JWT_SECRET } = require('../middleware/auth');
const { logAudit } = require('../middleware/rbac');
const { recordFailedLogin, clearFailedLogin } = require('../middleware/rateLimit');
const { getCreatorDeliveryMetrics } = require('../services/creatorMetrics.service');
const { sendOtpEmail } = require('../services/email.service');

// Dedicated cryptographic secret for temporary 2FA exchange tokens
const TWO_FACTOR_SECRET = crypto
  .createHmac('sha256', JWT_SECRET)
  .update('pmforgex_2fa_stage_v1')
  .digest('hex');

const MAX_OTP_ATTEMPTS = 5;

function generateSecureOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

function timingSafeCompareOtp(inputCode, storedCode) {
  const a = Buffer.from(String(inputCode || '').trim(), 'utf8');
  const b = Buffer.from(String(storedCode || '').trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function hasSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function shouldExposeDevOtp() {
  if (process.env.ALLOW_DEV_OTP === 'false') return false;
  if (process.env.ALLOW_DEV_OTP === 'true') return true;
  if (process.env.NODE_ENV === 'production' && hasSmtpConfigured()) {
    return false;
  }
  return true;
}

function login(req, res) {
  const { email, username, identifier, password } = req.body;
  const loginId = (identifier || username || email || '').toString().trim();

  if (!loginId || !password) {
    return res.status(400).json({ error: 'Debe ingresar su usuario o correo y su contraseña.' });
  }

  // Find user by either username OR email (case-insensitive)
  const user = db.prepare(`
    SELECT * FROM users 
    WHERE (LOWER(email) = LOWER(?) OR (username IS NOT NULL AND LOWER(username) = LOWER(?))) 
      AND deleted_at IS NULL
  `).get(loginId, loginId);

  if (!user) {
    recordFailedLogin(req);
    return res.status(401).json({ error: 'Credenciales inválidas.' });
  }

  if (user.status === 'suspended' || user.status !== 'active') {
    return res.status(403).json({ 
      error: 'Su cuenta se encuentra suspendida. Contacte a la administración de PMForgeX.' 
    });
  }

  const isMatch = bcrypt.compareSync(String(password), user.password_hash);
  if (!isMatch) {
    recordFailedLogin(req);
    logAudit(user.id, 'LOGIN_FAILED_PASSWORD', 'users', user.id, { identifier: loginId }, req);
    return res.status(401).json({ error: 'Credenciales inválidas.' });
  }

  clearFailedLogin(req);

  // Generate cryptographically random 6-digit numeric OTP code
  const otpCode = generateSecureOtp();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  // Save OTP code in database (cleaning any previous unused OTP for this user)
  db.prepare('DELETE FROM login_otps WHERE user_id = ?').run(user.id);
  db.prepare(`
    INSERT INTO login_otps (user_id, otp_code, expires_at, used, attempts)
    VALUES (?, ?, ?, 0, 0)
  `).run(user.id, otpCode, expiresAt);

  // Send verification code to user's registered email
  sendOtpEmail({
    toEmail: user.email,
    username: user.username || user.full_name,
    otpCode
  });

  // Issue temporary signed token valid for 10 minutes to verify the 2FA step
  const tempToken = jwt.sign(
    { id: user.id, stage: '2fa_pending', token_type: '2fa_pending' },
    TWO_FACTOR_SECRET,
    { algorithm: 'HS256', expiresIn: '10m' }
  );

  // Mask user email for privacy (e.g. ad***n@pmforgex.com)
  const emailParts = user.email.split('@');
  const maskedName = emailParts[0].length <= 2 
    ? emailParts[0][0] + '***' 
    : emailParts[0].slice(0, 2) + '***' + emailParts[0].slice(-1);
  const maskedEmail = `${maskedName}@${emailParts[1]}`;

  const responsePayload = {
    requires_2fa: true,
    temp_token: tempToken,
    masked_email: maskedEmail,
    username: user.username || user.email
  };

  if (shouldExposeDevOtp()) {
    responsePayload.dev_otp = otpCode;
  }

  return res.json(responsePayload);
}

function verify2FA(req, res) {
  const { temp_token, otp_code } = req.body;

  if (!temp_token || !otp_code) {
    return res.status(400).json({ error: 'Debe ingresar el código de verificación.' });
  }

  let decoded;
  try {
    decoded = jwt.verify(temp_token, TWO_FACTOR_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    return res.status(401).json({ error: 'La sesión de verificación ha expirado. Por favor inicie sesión nuevamente.' });
  }

  if (!decoded || decoded.token_type !== '2fa_pending' || decoded.stage !== '2fa_pending') {
    return res.status(401).json({ error: 'Token temporal inválido.' });
  }

  const userId = decoded.id;
  const user = db.prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL').get(userId);
  if (!user || user.status === 'suspended' || user.status !== 'active') {
    return res.status(403).json({ error: 'Usuario no autorizado o cuenta inactiva.' });
  }

  // Fetch latest active OTP for this user
  const otpRecord = db.prepare(`
    SELECT * FROM login_otps 
    WHERE user_id = ? AND used = 0
    ORDER BY id DESC LIMIT 1
  `).get(userId);

  if (!otpRecord) {
    return res.status(401).json({ error: 'No hay un código activo o ya fue utilizado. Inicia sesión nuevamente.' });
  }

  if (new Date(otpRecord.expires_at).getTime() < Date.now()) {
    db.prepare('UPDATE login_otps SET used = 1 WHERE id = ?').run(otpRecord.id);
    return res.status(401).json({ error: 'El código ha caducado. Solicite uno nuevo.' });
  }

  if ((otpRecord.attempts || 0) >= MAX_OTP_ATTEMPTS) {
    db.prepare('UPDATE login_otps SET used = 1 WHERE id = ?').run(otpRecord.id);
    return res.status(429).json({ error: 'Demasiados intentos fallidos con este código. Inicia sesión o solicita uno nuevo.' });
  }

  if (!timingSafeCompareOtp(otp_code, otpRecord.otp_code)) {
    const nextAttempts = (otpRecord.attempts || 0) + 1;
    const exhausted = nextAttempts >= MAX_OTP_ATTEMPTS ? 1 : 0;
    db.prepare('UPDATE login_otps SET attempts = ?, used = ? WHERE id = ?').run(nextAttempts, exhausted, otpRecord.id);
    logAudit(user.id, 'LOGIN_FAILED_2FA', 'users', user.id, { attempts: nextAttempts }, req);
    return res.status(401).json({
      error: exhausted
        ? 'Demasiados intentos fallidos. Código invalidado, inicia sesión nuevamente.'
        : 'El código ingresado es incorrecto.'
    });
  }

  // Mark OTP as used
  db.prepare('UPDATE login_otps SET used = 1 WHERE id = ?').run(otpRecord.id);

  // Issue official 24h JWT access token bound to live token_version
  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      token_type: 'access',
      token_version: Number(user.token_version || 1)
    },
    JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '24h' }
  );

  // Load creator profile if creator
  let creatorProfile = null;
  if (user.role === 'creator') {
    const rawProfile = db.prepare('SELECT * FROM creator_profiles WHERE user_id = ?').get(user.id);
    if (rawProfile) {
      creatorProfile = { ...rawProfile, ...getCreatorDeliveryMetrics(user.id) };
    }
  }

  logAudit(user.id, 'LOGIN_SUCCESS_2FA', 'users', user.id, { 
    email: user.email, 
    username: user.username, 
    role: user.role 
  }, req);

  const safeUser = {
    id: user.id,
    username: user.username,
    email: user.email,
    full_name: user.full_name,
    role: user.role,
    status: user.status,
    phone: user.phone,
    creator_profile: creatorProfile
  };

  return res.json({
    token,
    user: safeUser
  });
}

function resend2FA(req, res) {
  const { temp_token } = req.body;

  if (!temp_token) {
    return res.status(400).json({ error: 'Token temporal no proporcionado.' });
  }

  let decoded;
  try {
    decoded = jwt.verify(temp_token, TWO_FACTOR_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    return res.status(401).json({ error: 'La sesión ha expirado. Inicie sesión nuevamente.' });
  }

  if (!decoded || decoded.token_type !== '2fa_pending') {
    return res.status(401).json({ error: 'Token temporal inválido.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL').get(decoded.id);
  if (!user || user.status !== 'active') {
    return res.status(403).json({ error: 'Usuario no autorizado o inactivo.' });
  }

  const otpCode = generateSecureOtp();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  db.prepare('DELETE FROM login_otps WHERE user_id = ?').run(user.id);
  db.prepare(`
    INSERT INTO login_otps (user_id, otp_code, expires_at, used, attempts)
    VALUES (?, ?, ?, 0, 0)
  `).run(user.id, otpCode, expiresAt);

  sendOtpEmail({
    toEmail: user.email,
    username: user.username || user.full_name,
    otpCode
  });

  const payload = {
    success: true,
    message: 'Nuevo código de verificación enviado a su correo.'
  };
  if (shouldExposeDevOtp()) {
    payload.dev_otp = otpCode;
  }

  return res.json(payload);
}

function getMe(req, res) {
  let creatorProfile = null;
  if (req.user.role === 'creator') {
    const rawProfile = db.prepare('SELECT * FROM creator_profiles WHERE user_id = ?').get(req.user.id);
    if (rawProfile) {
      creatorProfile = { ...rawProfile, ...getCreatorDeliveryMetrics(req.user.id) };
    }
  }

  const userRecord = db.prepare('SELECT username FROM users WHERE id = ?').get(req.user.id);

  return res.json({
    user: {
      ...req.user,
      username: userRecord ? userRecord.username : null,
      creator_profile: creatorProfile
    }
  });
}

function changePassword(req, res) {
  const { current_password, new_password } = req.body;

  if (!current_password || !new_password) {
    return res.status(400).json({ error: 'Debe ingresar la contraseña actual y la nueva contraseña.' });
  }

  if (String(new_password).length < 6) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 6 caracteres.' });
  }

  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!user || !bcrypt.compareSync(String(current_password), user.password_hash)) {
    return res.status(400).json({ error: 'La contraseña actual no es correcta.' });
  }

  const newHash = bcrypt.hashSync(String(new_password), 10);
  db.prepare(`
    UPDATE users
    SET password_hash = ?,
        token_version = COALESCE(token_version, 1) + 1,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(newHash, req.user.id);

  logAudit(req.user.id, 'PASSWORD_CHANGED', 'users', req.user.id, {}, req);

  return res.json({ message: 'Contraseña actualizada con éxito. Tus sesiones anteriores han sido revocadas.' });
}

module.exports = {
  login,
  verify2FA,
  resend2FA,
  getMe,
  changePassword
};
