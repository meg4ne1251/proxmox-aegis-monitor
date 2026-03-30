// server/src/settings/routes.ts
import { Router, Response } from 'express';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { Config } from '../config';
import { logger } from '../utils/logger';
import type { AuthRequest } from '../auth/middleware';

export interface SettingsPayload {
  demoMode: boolean;
  proxmoxHost: string;
  proxmoxTokenId: string;
  proxmoxTokenSecret: string;
  proxmoxNode: string;
  proxmoxVerifySsl: boolean;
  pollIntervalMs: number;
}

// Callback to apply settings at runtime
type OnSettingsChange = (settings: SettingsPayload) => Promise<{ success: boolean; error?: string }>;

let onSettingsChange: OnSettingsChange | null = null;

export function setOnSettingsChange(cb: OnSettingsChange): void {
  onSettingsChange = cb;
}

function getEnvFilePath(): string {
  // Docker mounts .env to /app/data/.env, fallback to workspace root
  const dockerPath = '/app/data/.env';
  if (existsSync(dockerPath)) return dockerPath;
  // Development: look for .env relative to project root
  const devPath = resolve(__dirname, '../../../.env');
  if (existsSync(devPath)) return devPath;
  return dockerPath; // default for creation
}

function readEnvFile(): Record<string, string> {
  const envPath = getEnvFilePath();
  const entries: Record<string, string> = {};
  try {
    const content = readFileSync(envPath, 'utf-8');
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIndex = trimmed.indexOf('=');
      if (eqIndex === -1) continue;
      const key = trimmed.substring(0, eqIndex);
      const value = trimmed.substring(eqIndex + 1);
      entries[key] = value;
    }
  } catch {
    // File may not exist yet
  }
  return entries;
}

function writeEnvFile(entries: Record<string, string>): void {
  const envPath = getEnvFilePath();

  // Preserve comments and structure from existing file
  let existingLines: string[] = [];
  try {
    existingLines = readFileSync(envPath, 'utf-8').split('\n');
  } catch {
    // New file
  }

  const written = new Set<string>();
  const output: string[] = [];

  for (const line of existingLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      output.push(line);
      continue;
    }
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) {
      output.push(line);
      continue;
    }
    const key = trimmed.substring(0, eqIndex);
    if (key in entries) {
      output.push(`${key}=${entries[key]}`);
      written.add(key);
    } else {
      output.push(line);
    }
  }

  // Append any new keys
  for (const [key, value] of Object.entries(entries)) {
    if (!written.has(key)) {
      output.push(`${key}=${value}`);
    }
  }

  writeFileSync(envPath, output.join('\n'), 'utf-8');
  logger.info('SETTINGS', `Updated .env file at ${envPath}`);
}

function maskSecret(value: string): string {
  if (!value || value.length <= 8) return '••••••••';
  return value.substring(0, 4) + '••••' + value.substring(value.length - 4);
}

export function createSettingsRoutes(config: Config): Router {
  const router = Router();

  // GET /api/settings — return current settings (secrets masked)
  router.get('/', (req: AuthRequest, res: Response): void => {
    res.json({
      demoMode: config.demoMode,
      proxmoxHost: config.proxmoxHost,
      proxmoxTokenId: config.proxmoxTokenId,
      proxmoxTokenSecret: maskSecret(config.proxmoxTokenSecret),
      proxmoxNode: config.proxmoxNode,
      proxmoxVerifySsl: config.proxmoxVerifySsl,
      pollIntervalMs: config.pollIntervalMs,
    });
  });

  // PUT /api/settings — update settings, write .env, restart poller
  router.put('/', async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const body = req.body as Partial<SettingsPayload>;

      // Validate
      if (body.pollIntervalMs !== undefined) {
        if (body.pollIntervalMs < 1000 || body.pollIntervalMs > 60000) {
          res.status(400).json({ error: 'pollIntervalMs must be between 1000 and 60000' });
          return;
        }
      }

      if (body.proxmoxHost !== undefined && body.proxmoxHost && !body.proxmoxHost.startsWith('http')) {
        res.status(400).json({ error: 'proxmoxHost must start with http:// or https://' });
        return;
      }

      // Determine actual secret: if masked, keep existing
      let actualSecret = config.proxmoxTokenSecret;
      if (body.proxmoxTokenSecret && !body.proxmoxTokenSecret.includes('••••')) {
        actualSecret = body.proxmoxTokenSecret;
      }

      const newSettings: SettingsPayload = {
        demoMode: body.demoMode ?? config.demoMode,
        proxmoxHost: body.proxmoxHost ?? config.proxmoxHost,
        proxmoxTokenId: body.proxmoxTokenId ?? config.proxmoxTokenId,
        proxmoxTokenSecret: actualSecret,
        proxmoxNode: body.proxmoxNode ?? config.proxmoxNode,
        proxmoxVerifySsl: body.proxmoxVerifySsl ?? config.proxmoxVerifySsl,
        pollIntervalMs: body.pollIntervalMs ?? config.pollIntervalMs,
      };

      // Validate: if switching to real mode, ensure host/token are set
      if (!newSettings.demoMode) {
        if (!newSettings.proxmoxHost) {
          res.status(400).json({ error: 'PROXMOX_HOST is required when not in demo mode' });
          return;
        }
        if (!newSettings.proxmoxTokenId) {
          res.status(400).json({ error: 'PROXMOX_TOKEN_ID is required when not in demo mode' });
          return;
        }
        if (!newSettings.proxmoxTokenSecret) {
          res.status(400).json({ error: 'PROXMOX_TOKEN_SECRET is required when not in demo mode' });
          return;
        }
      }

      // Update config object in memory
      config.demoMode = newSettings.demoMode;
      config.proxmoxHost = newSettings.proxmoxHost;
      config.proxmoxTokenId = newSettings.proxmoxTokenId;
      config.proxmoxTokenSecret = newSettings.proxmoxTokenSecret;
      config.proxmoxNode = newSettings.proxmoxNode;
      config.proxmoxVerifySsl = newSettings.proxmoxVerifySsl;
      config.pollIntervalMs = newSettings.pollIntervalMs;

      // Write to .env file
      try {
        const envEntries = readEnvFile();
        envEntries['DEMO_MODE'] = String(newSettings.demoMode);
        envEntries['PROXMOX_HOST'] = newSettings.proxmoxHost;
        envEntries['PROXMOX_TOKEN_ID'] = newSettings.proxmoxTokenId;
        envEntries['PROXMOX_TOKEN_SECRET'] = newSettings.proxmoxTokenSecret;
        envEntries['PROXMOX_NODE'] = newSettings.proxmoxNode;
        envEntries['PROXMOX_VERIFY_SSL'] = String(newSettings.proxmoxVerifySsl);
        envEntries['POLL_INTERVAL_MS'] = String(newSettings.pollIntervalMs);
        writeEnvFile(envEntries);
      } catch (err) {
        logger.warn('SETTINGS', `Failed to write .env file: ${(err as Error).message}`);
        // Continue — in-memory config is already updated
      }

      // Notify runtime to switch poller/demo mode
      if (onSettingsChange) {
        const result = await onSettingsChange(newSettings);
        if (!result.success) {
          res.status(500).json({ error: result.error || 'Failed to apply settings' });
          return;
        }
      }

      logger.info('SETTINGS', `Settings updated by ${req.user?.username || 'unknown'} (demoMode=${newSettings.demoMode})`);

      res.json({
        success: true,
        demoMode: newSettings.demoMode,
        proxmoxHost: newSettings.proxmoxHost,
        proxmoxTokenId: newSettings.proxmoxTokenId,
        proxmoxTokenSecret: maskSecret(newSettings.proxmoxTokenSecret),
        proxmoxNode: newSettings.proxmoxNode,
        proxmoxVerifySsl: newSettings.proxmoxVerifySsl,
        pollIntervalMs: newSettings.pollIntervalMs,
      });
    } catch (error) {
      logger.error('SETTINGS', `Error updating settings: ${(error as Error).message}`);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // POST /api/settings/test — test Proxmox connection without saving
  router.post('/test', async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { proxmoxHost, proxmoxTokenId, proxmoxTokenSecret, proxmoxVerifySsl } = req.body;

      if (!proxmoxHost || !proxmoxTokenId) {
        res.status(400).json({ error: 'proxmoxHost and proxmoxTokenId are required' });
        return;
      }

      // Resolve actual secret
      let actualSecret = proxmoxTokenSecret;
      if (!actualSecret || actualSecret.includes('••••')) {
        actualSecret = config.proxmoxTokenSecret;
      }

      // Dynamic import to avoid circular deps
      const { ProxmoxClient } = await import('../proxmox/client');
      const testConfig: Config = {
        ...config,
        proxmoxHost,
        proxmoxTokenId,
        proxmoxTokenSecret: actualSecret,
        proxmoxVerifySsl: proxmoxVerifySsl ?? false,
      };

      const client = new ProxmoxClient(testConfig);
      const nodes = await client.getNodes();

      res.json({
        success: true,
        nodes: nodes.map(n => ({ name: n.node, status: n.status })),
      });
    } catch (error) {
      const message = (error as Error).message;
      logger.warn('SETTINGS', `Connection test failed: ${message}`);
      res.status(400).json({
        success: false,
        error: message.includes('401') || message.includes('403')
          ? 'AUTH_FAILED'
          : message.includes('ECONNREFUSED')
            ? 'CONNECTION_REFUSED'
            : message.includes('ENOTFOUND')
              ? 'HOST_NOT_FOUND'
              : 'CONNECTION_ERROR',
        message,
      });
    }
  });

  return router;
}
