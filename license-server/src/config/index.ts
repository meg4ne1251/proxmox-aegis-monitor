// license-server/src/config/index.ts
import { logger } from '../utils/logger';

export interface LicenseServerConfig {
  port: number;
  stripeSecretKey: string;
  stripeWebhookSecret: string;
  stripePriceId: string;
  checkoutSuccessUrl: string;
  checkoutCancelUrl: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  adminApiKey: string;
}

export function loadConfig(): LicenseServerConfig {
  const requiredVars = [
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'STRIPE_PRICE_ID',
    'CHECKOUT_SUCCESS_URL',
    'CHECKOUT_CANCEL_URL',
    'SMTP_HOST',
    'SMTP_USER',
    'SMTP_PASS',
    'SMTP_FROM',
    'ADMIN_API_KEY',
  ];

  const missing = requiredVars.filter((v) => !process.env[v]);
  if (missing.length > 0) {
    logger.error('Config', `Missing required environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }

  const adminApiKey = process.env.ADMIN_API_KEY!;
  if (adminApiKey.length < 32) {
    logger.error('Config', 'ADMIN_API_KEY must be at least 32 characters for brute-force resistance');
    process.exit(1);
  }

  return {
    port: Number(process.env.LICENSE_SERVER_PORT || 4100),
    stripeSecretKey: process.env.STRIPE_SECRET_KEY!,
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET!,
    stripePriceId: process.env.STRIPE_PRICE_ID!,
    checkoutSuccessUrl: process.env.CHECKOUT_SUCCESS_URL!,
    checkoutCancelUrl: process.env.CHECKOUT_CANCEL_URL!,
    smtpHost: process.env.SMTP_HOST!,
    smtpPort: Number(process.env.SMTP_PORT || 587),
    smtpSecure: process.env.SMTP_SECURE === 'true',
    smtpUser: process.env.SMTP_USER!,
    smtpPass: process.env.SMTP_PASS!,
    smtpFrom: process.env.SMTP_FROM!,
    adminApiKey,
  };
}
