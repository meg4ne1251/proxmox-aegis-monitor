// server/src/license/routes.ts
import { Router, Response } from 'express';
import { AuthRequest } from '../auth/middleware';
import { validateLicenseKey } from './validator';
import { logger } from '../utils/logger';
import type { LicensePayload, LicenseInfo } from '@shared/types';

const DEFAULT_FREE_FEATURES = ['bridge_view'] as const;

interface LicenseState {
  tier: 'free' | 'pro';
  features: string[];
  licensee: string | null;
  activatedAt: string | null;
  payload: LicensePayload | null;
}

let currentLicense: LicenseState = {
  tier: 'free',
  features: [...DEFAULT_FREE_FEATURES],
  licensee: null,
  activatedAt: null,
  payload: null,
};

let onLicenseChange: ((info: LicenseInfo) => void) | null = null;

export function setOnLicenseChange(cb: (info: LicenseInfo) => void): void {
  onLicenseChange = cb;
}

export function initializeLicense(licenseKey: string): void {
  if (!licenseKey) {
    logger.info('LICENSE', 'No license key configured, running as Free tier');
    return;
  }

  const result = validateLicenseKey(licenseKey);
  if (result.valid && result.payload) {
    currentLicense = {
      tier: 'pro',
      features: result.payload.features,
      licensee: result.payload.licensee.email,
      activatedAt: result.payload.issuedAt,
      payload: result.payload,
    };
    logger.info('LICENSE', `License: Pro (licensee: ${result.payload.licensee.email})`);
  } else {
    logger.warn('LICENSE', `Invalid license key, falling back to Free tier (error: ${result.error})`);
  }
}

export function getCurrentLicenseInfo(): LicenseInfo {
  return { tier: currentLicense.tier, features: currentLicense.features };
}

export function createLicenseRoutes(): Router {
  const router = Router();

  // GET /api/license/status
  router.get('/status', (_req: AuthRequest, res: Response): void => {
    res.json({
      valid: true,
      tier: currentLicense.tier,
      features: currentLicense.features,
      licensee: currentLicense.licensee,
      activatedAt: currentLicense.activatedAt,
    });
  });

  // POST /api/license/activate
  router.post('/activate', (req: AuthRequest, res: Response): void => {
    const { licenseKey } = req.body;
    if (!licenseKey || typeof licenseKey !== 'string') {
      res.status(400).json({ success: false, error: 'INVALID_KEY', message: 'License key is required' });
      return;
    }

    const result = validateLicenseKey(licenseKey);

    if (!result.valid || !result.payload) {
      const errorMap: Record<string, { error: string; message: string }> = {
        INVALID_FORMAT: { error: 'INVALID_KEY', message: 'The license key is invalid.' },
        SIGNATURE_INVALID: { error: 'SIGNATURE_INVALID', message: 'License key signature verification failed.' },
        DECODE_ERROR: { error: 'INVALID_KEY', message: 'The license key could not be decoded.' },
        NO_PUBLIC_KEY: { error: 'INVALID_KEY', message: 'License verification is not available.' },
      };
      const errInfo = errorMap[result.error || 'INVALID_FORMAT'] || errorMap['INVALID_FORMAT'];
      res.status(400).json({ success: false, ...errInfo });
      return;
    }

    // Update in-memory license state
    currentLicense = {
      tier: 'pro',
      features: result.payload.features,
      licensee: result.payload.licensee.email,
      activatedAt: result.payload.issuedAt,
      payload: result.payload,
    };

    logger.info('LICENSE', `License activated via API (licensee: ${result.payload.licensee.email})`);

    // Notify all WebSocket clients
    if (onLicenseChange) {
      onLicenseChange({ tier: 'pro', features: result.payload.features });
    }

    res.json({
      success: true,
      tier: 'pro',
      features: result.payload.features,
      licensee: result.payload.licensee.email,
      message: 'License activated. Add LICENSE_KEY to your .env file to persist across restarts.',
    });
  });

  // POST /api/license/deactivate
  router.post('/deactivate', (_req: AuthRequest, res: Response): void => {
    currentLicense = {
      tier: 'free',
      features: [...DEFAULT_FREE_FEATURES],
      licensee: null,
      activatedAt: null,
      payload: null,
    };

    logger.info('LICENSE', 'License deactivated locally');

    if (onLicenseChange) {
      onLicenseChange({ tier: 'free', features: [...DEFAULT_FREE_FEATURES] });
    }

    res.json({
      success: true,
      message: 'License deactivated locally. Remove LICENSE_KEY from your .env file and restart to complete.',
    });
  });

  return router;
}
