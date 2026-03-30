// license-server/src/stripe/checkout.ts
import { Router, Request, Response } from 'express';
import Stripe from 'stripe';
import type { LicenseServerConfig } from '../config';
import { logger } from '../utils/logger';

export function createCheckoutRoutes(config: LicenseServerConfig): Router {
  const router = Router();
  const stripe = new Stripe(config.stripeSecretKey, { apiVersion: '2024-04-10' as Stripe.LatestApiVersion });

  // POST /checkout/create-session
  router.post('/create-session', async (req: Request, res: Response) => {
    try {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        line_items: [
          {
            price: config.stripePriceId,
            quantity: 1,
          },
        ],
        success_url: config.checkoutSuccessUrl,
        cancel_url: config.checkoutCancelUrl,
      });

      res.json({ url: session.url });
    } catch (err) {
      logger.error('Checkout', `Failed to create checkout session: ${(err as Error).message}`);
      res.status(500).json({ error: 'Failed to create checkout session' });
    }
  });

  return router;
}
