// license-server/src/license/routes.ts
import { Router, Request, Response } from 'express';
import { timingSafeEqual } from 'crypto';
import { generateLicenseKey } from './generator';
import { insertLicense, listLicenses, findLicenseById, revokeLicense } from '../db/client';
import { sendLicenseEmail } from '../email/sender';
import { logger } from '../utils/logger';
import type { LicenseServerConfig } from '../config';

function verifyApiKey(input: string, expected: string): boolean {
  const inputBuf = Buffer.from(input);
  const expectedBuf = Buffer.from(expected);
  if (inputBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(inputBuf, expectedBuf);
}

export function createAdminRoutes(config: LicenseServerConfig): Router {
  const router = Router();

  // Admin auth middleware
  router.use((req: Request, res: Response, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const token = authHeader.substring(7);
    if (!verifyApiKey(token, config.adminApiKey)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    next();
  });

  // GET /admin/licenses - List licenses with pagination
  router.get('/licenses', (req: Request, res: Response) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const status = req.query.status as string | undefined;
    const email = req.query.email as string | undefined;

    const result = listLicenses({ page, limit, status, email });
    const totalPages = Math.ceil(result.total / limit);

    res.json({
      data: result.data.map((row) => ({
        id: row.id,
        licensee_email: row.licensee_email,
        licensee_name: row.licensee_name,
        type: row.type,
        status: row.status,
        issued_at: row.issued_at,
        revoked_at: row.revoked_at,
      })),
      pagination: {
        page,
        limit,
        total: result.total,
        totalPages,
      },
    });
  });

  // GET /admin/licenses/:id - Get license details
  router.get('/licenses/:id', (req: Request, res: Response) => {
    const license = findLicenseById(req.params.id);
    if (!license) {
      res.status(404).json({ error: 'License not found' });
      return;
    }
    res.json(license);
  });

  // POST /admin/licenses/generate - Manual license generation
  router.post('/licenses/generate', async (req: Request, res: Response) => {
    const { email, name, sendEmail: shouldSendEmail } = req.body;

    if (!email || typeof email !== 'string') {
      res.status(400).json({ error: 'email is required' });
      return;
    }

    try {
      const generated = generateLicenseKey({
        email,
        name,
        stripePaymentIntentId: null,
        stripeCustomerId: null,
      });

      insertLicense({
        id: generated.id,
        stripePaymentIntentId: null,
        stripeCustomerId: null,
        licenseeEmail: email,
        licenseeName: name || null,
        licenseKey: generated.licenseKey,
        type: 'pro',
        features: generated.payload.features,
        issuedAt: generated.payload.issuedAt,
      });

      logger.info('Admin', `License generated: ${generated.id} for ${email}`);

      if (shouldSendEmail) {
        await sendLicenseEmail(generated);
      }

      res.status(201).json({
        id: generated.id,
        licenseKey: generated.licenseKey,
        licensee_email: email,
        issued_at: generated.payload.issuedAt,
      });
    } catch (err) {
      logger.error('Admin', `Failed to generate license: ${(err as Error).message}`);
      res.status(500).json({ error: 'Failed to generate license' });
    }
  });

  // POST /admin/licenses/:id/revoke - Revoke a license
  router.post('/licenses/:id/revoke', (req: Request, res: Response) => {
    const success = revokeLicense(req.params.id);
    if (!success) {
      res.status(404).json({ error: 'License not found or already revoked' });
      return;
    }
    logger.info('Admin', `License revoked: ${req.params.id}`);
    res.json({ success: true });
  });

  // POST /admin/licenses/:id/resend-email - Resend license email
  router.post('/licenses/:id/resend-email', async (req: Request, res: Response) => {
    const license = findLicenseById(req.params.id);
    if (!license) {
      res.status(404).json({ error: 'License not found' });
      return;
    }

    try {
      await sendLicenseEmail({
        id: license.id,
        licenseKey: license.license_key,
        payload: {
          id: license.id,
          type: license.type as 'pro',
          licensee: {
            email: license.licensee_email,
            name: license.licensee_name || undefined,
          },
          features: JSON.parse(license.features),
          issuedAt: license.issued_at,
          version: 1,
        },
        stripePaymentIntentId: license.stripe_payment_intent_id,
        stripeCustomerId: license.stripe_customer_id,
      });
      logger.info('Admin', `License email re-sent: ${license.id} to ${license.licensee_email}`);
      res.json({ success: true });
    } catch (err) {
      logger.error('Admin', `Failed to resend email: ${(err as Error).message}`);
      res.status(500).json({ error: 'Failed to resend email' });
    }
  });

  return router;
}
