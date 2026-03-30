// server/src/auth/routes.ts
import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { StringValue } from 'ms';
import { timingSafeEqual, createHash } from 'crypto';
import { Config } from '../config';
import { logger } from '../utils/logger';

function verifyPassword(input: string, stored: string): boolean {
  const inputHash = createHash('sha256').update(input).digest();
  const storedHash = createHash('sha256').update(stored).digest();
  return timingSafeEqual(inputHash, storedHash);
}

export function createAuthRoutes(config: Config): Router {
  const router = Router();

  router.post('/login', (req: Request, res: Response): void => {
    const { username, password } = req.body;

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }

    if (
      username !== config.dashboardUsername ||
      !verifyPassword(password, config.dashboardPassword)
    ) {
      const sanitizedUser = username.replace(/[\x00-\x1F\x7F]/g, '').substring(0, 64);
      logger.warn('AUTH', `Failed login attempt for user: ${sanitizedUser}`);
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const expiresIn = config.jwtExpiresIn as StringValue;
    const token = jwt.sign(
      { username },
      config.jwtSecret,
      { algorithm: 'HS256', expiresIn }
    );

    // Calculate numeric expiry for response
    const decoded = jwt.decode(token) as { exp: number; iat: number };
    const expiresInSeconds = decoded.exp - decoded.iat;

    logger.info('AUTH', `User ${username} logged in successfully`);
    res.json({ token, expiresIn: expiresInSeconds });
  });

  return router;
}
