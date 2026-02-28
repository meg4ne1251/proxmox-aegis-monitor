// license-server/src/stripe/webhook.ts
import { Router, Request, Response } from 'express';
import Stripe from 'stripe';
import { generateLicenseKey } from '../license/generator';
import { insertLicense, findLicenseByPaymentIntent } from '../db/client';
import { sendLicenseEmail } from '../email/sender';
import { logger } from '../utils/logger';
import type { LicenseServerConfig } from '../config';

export function createWebhookRoutes(config: LicenseServerConfig): Router {
  const router = Router();
  const stripe = new Stripe(config.stripeSecretKey, { apiVersion: '2024-04-10' as Stripe.LatestApiVersion });

  // POST /stripe/webhook
  // Note: This route must use express.raw() middleware, NOT express.json()
  router.post(
    '/',
    (req: Request, res: Response) => {
      const sig = req.headers['stripe-signature'] as string;

      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(req.body, sig, config.stripeWebhookSecret);
      } catch (err) {
        logger.warn('Webhook', `Stripe webhook signature verification failed: ${(err as Error).message}`);
        res.status(400).json({ error: 'Webhook signature verification failed' });
        return;
      }

      logger.info('Webhook', `Stripe webhook received: ${event.type}`);

      if (event.type === 'checkout.session.completed') {
        handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session)
          .then(() => res.json({ received: true }))
          .catch((err) => {
            logger.error('Webhook', `Error processing webhook: ${(err as Error).message}`);
            res.status(500).json({ error: 'Internal error' });
          });
      } else {
        // Unhandled event type
        res.json({ received: true });
      }
    },
  );

  return router;
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
  const paymentIntentId = session.payment_intent as string;
  const customerEmail = session.customer_details?.email;
  const customerName = session.customer_details?.name;
  const customerId = session.customer as string | null;

  if (!paymentIntentId || !customerEmail) {
    logger.warn('Webhook', 'Missing payment_intent or customer email in checkout session');
    return;
  }

  // Idempotency check - prevent duplicate license generation
  const existing = findLicenseByPaymentIntent(paymentIntentId);
  if (existing) {
    logger.info('Webhook', `Duplicate webhook for payment_intent: ${paymentIntentId}`);
    return;
  }

  // Generate license
  const generated = generateLicenseKey({
    email: customerEmail,
    name: customerName || undefined,
    stripePaymentIntentId: paymentIntentId,
    stripeCustomerId: customerId,
  });

  // Save to database
  insertLicense({
    id: generated.id,
    stripePaymentIntentId: paymentIntentId,
    stripeCustomerId: customerId,
    licenseeEmail: customerEmail,
    licenseeName: customerName || null,
    licenseKey: generated.licenseKey,
    type: 'pro',
    features: generated.payload.features,
    issuedAt: generated.payload.issuedAt,
  });

  logger.info('Webhook', `License generated: ${generated.id} for ${customerEmail}`);

  // Send email (non-blocking - failures are logged but don't crash)
  await sendLicenseEmail(generated);
}
