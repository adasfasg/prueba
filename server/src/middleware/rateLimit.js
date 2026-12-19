/**
 * Lightweight in-memory rate limiter & brute-force protection middleware.
 */
const stores = [];

function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 60,
  message = 'Demasiadas solicitudes. Intenta nuevamente más tarde.',
  keyGenerator
} = {}) {
  const hits = new Map();
  stores.push({ hits, windowMs });

  return (req, res, next) => {
    const now = Date.now();
    const rawKey = typeof keyGenerator === 'function'
      ? keyGenerator(req)
      : (req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown');
    const key = String(rawKey || 'unknown');

    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    if (entry.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: message,
        retry_after_seconds: retryAfterSec
      });
    }

    next();
  };
}

// Track failed login attempts per (IP + identifier) to block credential stuffing / brute force
const failedLogins = new Map();
const LOGIN_LOCK_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGIN_ATTEMPTS = 8;
stores.push({ hits: failedLogins, windowMs: LOGIN_LOCK_WINDOW_MS });

function getLoginAttemptKey(req) {
  const ip = req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
  const id = (req.body?.identifier || req.body?.username || req.body?.email || '').toString().trim().toLowerCase();
  return `${ip}::${id || '_empty'}`;
}

function checkLoginLockout(req, res, next) {
  const key = getLoginAttemptKey(req);
  const now = Date.now();
  const entry = failedLogins.get(key);
  if (entry && entry.resetAt > now && entry.count >= MAX_FAILED_LOGIN_ATTEMPTS) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    res.set('Retry-After', String(retryAfterSec));
    return res.status(429).json({
      error: 'Cuenta o IP bloqueada temporalmente por múltiples intentos fallidos. Espera unos minutos antes de reintentar.',
      retry_after_seconds: retryAfterSec
    });
  }
  if (entry && entry.resetAt <= now) {
    failedLogins.delete(key);
  }
  next();
}

function recordFailedLogin(req) {
  const key = getLoginAttemptKey(req);
  const now = Date.now();
  let entry = failedLogins.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + LOGIN_LOCK_WINDOW_MS };
  }
  entry.count += 1;
  failedLogins.set(key, entry);
  return entry.count;
}

function clearFailedLogin(req) {
  failedLogins.delete(getLoginAttemptKey(req));
}

// Periodic cleanup so memory does not grow unbounded (unref so process can exit cleanly)
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const store of stores) {
    for (const [k, v] of store.hits.entries()) {
      if (v.resetAt <= now) {
        store.hits.delete(k);
      }
    }
  }
}, 5 * 60 * 1000);
if (typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref();
}

module.exports = {
  createRateLimiter,
  checkLoginLockout,
  recordFailedLogin,
  clearFailedLogin
};
