// license-server/src/index.ts
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { existsSync } from 'fs';
import { join } from 'path';

import { loadConfig } from './config';
import { initDatabase, closeDatabase } from './db/client';
import { initEmailTransporter } from './email/sender';
import { createAdminRoutes } from './license/routes';
import { createCheckoutRoutes } from './stripe/checkout';
import { createWebhookRoutes } from './stripe/webhook';
import { logger } from './utils/logger';

// ============================================================
// Startup validation
// ============================================================
const privateKeyPath = join(process.cwd(), 'keys', 'private.pem');
if (!existsSync(privateKeyPath)) {
  logger.error('Startup', `Private key not found at ${privateKeyPath}. Run 'npx tsx scripts/generate-keypair.ts' first.`);
  process.exit(1);
}

const config = loadConfig();

// ============================================================
// Initialize services
// ============================================================
initDatabase();
initEmailTransporter();

// ============================================================
// Express app
// ============================================================
const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());

// Checkout rate limiting
const checkoutLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests' },
});

// ============================================================
// Routes
// ============================================================

// Health check (no auth)
app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Stripe webhook - must use raw body for signature verification
app.use('/stripe/webhook', express.raw({ type: 'application/json' }), createWebhookRoutes(config));

// JSON parsing for all other routes
app.use(express.json());

// Checkout (public, rate limited)
app.use('/checkout', checkoutLimiter, createCheckoutRoutes(config));

// Admin API (authenticated)
app.use('/admin', createAdminRoutes(config));

// ============================================================
// Start server
// ============================================================
const server = app.listen(config.port, () => {
  logger.info('Server', `License server running on port ${config.port}`);
});

// ============================================================
// Graceful shutdown
// ============================================================
let isShuttingDown = false;

function shutdown(signal: string) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info('Server', `${signal} received. Starting graceful shutdown...`);

  const forceTimeout = setTimeout(() => {
    logger.error('Server', 'Graceful shutdown timed out (10s). Forcing exit.');
    process.exit(1);
  }, 10_000);

  server.close(() => {
    closeDatabase();
    clearTimeout(forceTimeout);
    logger.info('Server', 'Graceful shutdown complete.');
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
