const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { db } = require('../db');

function resolveJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 32) {
    return process.env.JWT_SECRET.trim();
  }
  const dataDir = path.resolve(__dirname, '../../data');
  const secretFile = path.join(dataDir, '.jwt_secret');
  try {
    if (fs.existsSync(secretFile)) {
      const stored = fs.readFileSync(secretFile, 'utf8').trim();
      if (stored.length >= 32) return stored;
    }
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const generated = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch (err) {
    // Ephemeral strong fallback if filesystem is read-only
    return crypto.randomBytes(48).toString('hex');
  }
}

const JWT_SECRET = resolveJwtSecret();

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({ error: 'Acceso denegado: Token de autenticación requerido.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });

    if (!decoded || !decoded.id || (decoded.token_type && decoded.token_type !== 'access')) {
      return res.status(403).json({ error: 'Token inválido para acceso a recursos.' });
    }

    // Fetch live user status & token_version from DB
    const user = db.prepare(`
      SELECT id, email, full_name, role, status, phone, token_version, created_at, deleted_at 
      FROM users 
      WHERE id = ?
    `).get(decoded.id);

    if (!user || user.deleted_at !== null) {
      return res.status(401).json({ error: 'Usuario no encontrado o dado de baja.' });
    }

    if (user.status === 'suspended' || user.status !== 'active') {
      return res.status(403).json({ 
        error: 'Su cuenta ha sido suspendida. Por favor, contacte con la administración de PMForgeX.' 
      });
    }

    const tokenVer = Number(decoded.token_version || 1);
    const liveVer = Number(user.token_version || 1);
    if (tokenVer !== liveVer) {
      return res.status(401).json({ error: 'Sesión revocada por cambio de credenciales o permisos. Inicia sesión nuevamente.' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Sesión expirada o token inválido.' });
  }
}

module.exports = {
  authenticateToken,
  JWT_SECRET
};
