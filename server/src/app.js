const express = require('express');
const cors = require('cors');
const path = require('node:path');
const fs = require('node:fs');
const { createRateLimiter } = require('./middleware/rateLimit');

// Routes
const authRoutes = require('./routes/auth.routes');
const publicRoutes = require('./routes/public.routes');
const usersRoutes = require('./routes/users.routes');
const serversRoutes = require('./routes/servers.routes');
const creatorsRoutes = require('./routes/creators.routes');
const campaignsRoutes = require('./routes/campaigns.routes');
const evidencesRoutes = require('./routes/evidences.routes');
const metricsRoutes = require('./routes/metrics.routes');
const auditRoutes = require('./routes/audit.routes');
const notificationsRoutes = require('./routes/notifications.routes');
const uploadRoutes = require('./routes/upload.routes');
const financialsRoutes = require('./routes/financials.routes');
const contractsRoutes = require('./routes/contracts.routes');
const referralsRoutes = require('./routes/referrals.routes');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// HTTP Security Headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );
  next();
});

// Strict Origin-aware CORS (allows configured origins, local dev, and same-host; blocks arbitrary third-party origins)
const configuredOrigins = [
  ...(process.env.CORS_ORIGINS || '').split(','),
  ...(process.env.CORS_ORIGIN || '').split(','),
  process.env.RENDER_EXTERNAL_URL || ''
]
  .map(o => o.trim())
  .filter(Boolean)
  .filter(o => o !== '*');

app.use((req, res, next) => {
  const reqHost = req.headers['x-forwarded-host'] || req.headers.host;
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (configuredOrigins.includes(origin)) return callback(null, true);
      try {
        const parsed = new URL(origin);
        const isLocalDev = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
        const isSameHost = reqHost && String(reqHost).split(',')[0].trim() === parsed.host;
        if (isLocalDev || isSameHost) {
          return callback(null, true);
        }
      } catch (e) {
        // invalid Origin header
      }
      const corsErr = new Error('Origen CORS no autorizado.');
      corsErr.status = 403;
      return callback(corsErr);
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })(req, res, next);
});

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Global API flood protection
const globalApiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 1200,
  message: 'Límite de peticiones por minuto excedido. Intenta nuevamente en unos segundos.'
});
app.use('/api', globalApiLimiter);

// Serve brand assets directly
const assetsPath = path.resolve(__dirname, '../../assets');
if (fs.existsSync(assetsPath)) {
  app.use('/assets', express.static(assetsPath, { dotfiles: 'deny' }));
}

// Serve uploaded evidences screenshots with anti-sniffing & anti-XSS protections
const uploadsPath = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath, { recursive: true });
}
const SAFE_SERVABLE_UPLOAD_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.pdf', '.csv', '.txt', '.xlsx', '.xls']);
const INLINE_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
app.use('/uploads', (req, res, next) => {
  const ext = path.extname(req.path || '').toLowerCase();
  if (!ext || !SAFE_SERVABLE_UPLOAD_EXTS.has(ext)) {
    return res.status(403).json({ error: 'Tipo de archivo no permitido.' });
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  if (!INLINE_IMAGE_EXTS.has(ext)) {
    res.setHeader('Content-Disposition', 'attachment');
  }
  next();
}, express.static(uploadsPath, { dotfiles: 'deny', index: false }));

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/servers', serversRoutes);
app.use('/api/creators', creatorsRoutes);
app.use('/api/campaigns', campaignsRoutes);
app.use('/api/evidences', evidencesRoutes);
app.use('/api/metrics', metricsRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/financials', financialsRoutes);
app.use('/api/contracts', contractsRoutes);
app.use('/api/referrals', referralsRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'PMForgeX API',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Serve frontend build in production if present
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath, { dotfiles: 'deny' }));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ error: 'Endpoint API no encontrado.' });
    }
    if (req.path.startsWith('/assets/')) {
      return res.status(404).end();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// Global error handler (masks internal details on 500 errors)
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  console.error('[PMForgeX Error Handler]:', err);
  if (status < 500) {
    return res.status(status).json({
      error: err.message || 'Solicitud inválida.'
    });
  }
  return res.status(500).json({
    error: 'Error interno del servidor.'
  });
});

module.exports = app;
