// server/src/index.ts
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import { loadConfig } from './config';
import { logger } from './utils/logger';
import { createAuthRoutes } from './auth/routes';
import { createAuthMiddleware } from './auth/middleware';
import { createLicenseRoutes, initializeLicense, getCurrentLicenseInfo, setOnLicenseChange } from './license/routes';
import { WebSocketHandler } from './websocket/handler';
import { ProxmoxPoller } from './proxmox/poller';
import { generateDemoMetrics, generateDemoLogs } from './proxmox/demo';

async function main() {
  const config = loadConfig();

  logger.info('SERVER', `Starting Server Guardian 3D backend (demo=${config.demoMode})`);

  // Initialize license
  initializeLicense(config.licenseKey);

  // Express setup
  const app = express();
  const httpServer = createServer(app);

  // Security middleware
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  // Rate limiting
  const loginLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 10,
    message: { error: 'Too many login attempts, please try again later' },
    standardHeaders: true,
    legacyHeaders: false,
  });

  const licenseLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 5,
    message: { error: 'Too many activation attempts, please try again later' },
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Auth middleware
  const authMiddleware = createAuthMiddleware(config);

  // Routes
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', loginLimiter, createAuthRoutes(config));
  app.use('/api/license', authMiddleware, licenseLimiter, createLicenseRoutes());

  // WebSocket
  const wsHandler = new WebSocketHandler(httpServer, config);

  // License change notification
  setOnLicenseChange((info) => {
    wsHandler.broadcastLicenseStatus(info);
  });

  // Send license status on connection
  const licenseInfo = getCurrentLicenseInfo();
  wsHandler.sendInitialLicenseStatus(licenseInfo);

  // Start polling or demo mode
  let poller: ProxmoxPoller | null = null;
  let demoInterval: ReturnType<typeof setTimeout> | null = null;

  if (config.demoMode) {
    logger.info('SERVER', 'Running in DEMO MODE with simulated data');

    const emitDemo = () => {
      const data = generateDemoMetrics();
      wsHandler.broadcastMetrics(data);
      wsHandler.broadcastConnectionStatus({ connected: true });

      // Generate demo task logs
      const demoLogs = generateDemoLogs();
      if (demoLogs.length > 0) {
        wsHandler.broadcastLogs(demoLogs);
      }

      demoInterval = setTimeout(emitDemo, config.pollIntervalMs);
    };
    emitDemo();
  } else {
    poller = new ProxmoxPoller(config);
    poller.setOnMetrics((data) => wsHandler.broadcastMetrics(data));
    poller.setOnConnectionStatus((status) => wsHandler.broadcastConnectionStatus(status));
    poller.setOnLogs((logs) => wsHandler.broadcastLogs(logs));

    try {
      await poller.initialize();
      poller.start();
    } catch (error) {
      logger.error('SERVER', `Failed to initialize Proxmox connection: ${(error as Error).message}`);
      process.exit(1);
    }
  }

  // Start HTTP server
  httpServer.listen(config.port, () => {
    logger.info('SERVER', `Backend listening on port ${config.port}`);
  });

  // Graceful shutdown
  const shutdown = async () => {
    logger.info('SERVER', 'Shutting down...');

    const shutdownTimeout = setTimeout(() => {
      logger.error('SERVER', 'Shutdown timeout exceeded, forcing exit');
      process.exit(1);
    }, 10000);

    try {
      // 1. Stop polling
      if (poller) poller.stop();
      if (demoInterval) clearTimeout(demoInterval);

      // 2. Disconnect all WebSocket clients
      wsHandler.disconnectAll();

      // 3. Close Socket.io
      await wsHandler.close();

      // 4. Close HTTP server
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      });

      clearTimeout(shutdownTimeout);
      logger.info('SERVER', 'Shutdown complete');
      process.exit(0);
    } catch (error) {
      logger.error('SERVER', `Shutdown error: ${(error as Error).message}`);
      clearTimeout(shutdownTimeout);
      process.exit(1);
    }
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((error) => {
  logger.error('SERVER', `Fatal error: ${(error as Error).message}`);
  process.exit(1);
});
