// server/src/config/index.ts
import { logger } from '../utils/logger';

export interface Config {
  // Proxmox
  proxmoxHost: string;
  proxmoxTokenId: string;
  proxmoxTokenSecret: string;
  proxmoxVerifySsl: boolean;
  proxmoxNode: string;
  proxmoxApiTimeoutMs: number;
  proxmoxApiRetryCount: number;

  // Polling
  pollIntervalMs: number;

  // Auth
  dashboardUsername: string;
  dashboardPassword: string;
  jwtSecret: string;
  jwtExpiresIn: string;

  // Server
  port: number;
  corsOrigin: string[];

  // Mode
  demoMode: boolean;

  // License
  licenseKey: string;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    logger.error('CONFIG', `Required environment variable ${name} is not set`);
    process.exit(1);
  }
  return value;
}

function clampPollInterval(value: number): number {
  if (value < 1000) {
    logger.warn('CONFIG', 'POLL_INTERVAL_MS is below minimum (1000ms), using 1000ms');
    return 1000;
  }
  if (value > 60000) {
    logger.warn('CONFIG', 'POLL_INTERVAL_MS exceeds maximum (60000ms), using 60000ms');
    return 60000;
  }
  return value;
}

export function loadConfig(): Config {
  const demoMode = process.env.DEMO_MODE === 'true';

  // Always required
  const dashboardPassword = requireEnv('DASHBOARD_PASSWORD');
  const jwtSecret = requireEnv('JWT_SECRET');
  const corsOriginRaw = requireEnv('CORS_ORIGIN');

  if (jwtSecret.length < 32) {
    logger.error('CONFIG', 'JWT_SECRET must be at least 32 characters');
    process.exit(1);
  }

  // Proxmox vars - required only when not in demo mode
  let proxmoxHost = '';
  let proxmoxTokenId = '';
  let proxmoxTokenSecret = '';

  if (!demoMode) {
    proxmoxHost = requireEnv('PROXMOX_HOST');
    proxmoxTokenId = requireEnv('PROXMOX_TOKEN_ID');
    proxmoxTokenSecret = requireEnv('PROXMOX_TOKEN_SECRET');
  }

  const pollIntervalMs = clampPollInterval(
    parseInt(process.env.POLL_INTERVAL_MS || '3000', 10)
  );

  const corsOrigin = corsOriginRaw.split(',').map(s => s.trim()).filter(Boolean);

  return {
    proxmoxHost,
    proxmoxTokenId,
    proxmoxTokenSecret,
    proxmoxVerifySsl: process.env.PROXMOX_VERIFY_SSL === 'true',
    proxmoxNode: process.env.PROXMOX_NODE || '',
    proxmoxApiTimeoutMs: parseInt(process.env.PROXMOX_API_TIMEOUT_MS || '5000', 10),
    proxmoxApiRetryCount: parseInt(process.env.PROXMOX_API_RETRY_COUNT || '3', 10),
    pollIntervalMs,
    dashboardUsername: process.env.DASHBOARD_USERNAME || 'admin',
    dashboardPassword,
    jwtSecret,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
    port: parseInt(process.env.PORT || '4000', 10),
    corsOrigin,
    demoMode,
    licenseKey: process.env.LICENSE_KEY || '',
  };
}
