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
import { createSettingsRoutes, setOnSettingsChange } from './settings/routes';
import type { SettingsPayload } from './settings/routes';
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
  app.use('/api/settings', authMiddleware, createSettingsRoutes(config));

  // WebSocket
  const wsHandler = new WebSocketHandler(httpServer, config);

  // License change notification
  setOnLicenseChange((info) => {
    wsHandler.broadcastLicenseStatus(info);
  });

  // Send license status on connection
  const licenseInfo = getCurrentLicenseInfo();
  wsHandler.sendInitialLicenseStatus(licenseInfo);

  // ============================================================
  // Dynamic Poller / Demo Mode Management
  // ============================================================

  let poller: ProxmoxPoller | null = null;
  let demoInterval: ReturnType<typeof setTimeout> | null = null;

  function stopCurrentMode(): void {
    if (poller) {
      poller.stop();
      poller = null;
    }
    if (demoInterval) {
      clearTimeout(demoInterval);
      demoInterval = null;
    }
  }

  function startDemoMode(): void {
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
  }

  async function startProxmoxMode(): Promise<void> {
    poller = new ProxmoxPoller(config);
    poller.setOnMetrics((data) => wsHandler.broadcastMetrics(data));
    poller.setOnConnectionStatus((status) => wsHandler.broadcastConnectionStatus(status));
    poller.setOnLogs((logs) => wsHandler.broadcastLogs(logs));

    await poller.initialize();
    poller.start();
  }

  // Register settings change callback
  setOnSettingsChange(async (settings: SettingsPayload) => {
    try {
      stopCurrentMode();

      if (settings.demoMode) {
        startDemoMode();
      } else {
        await startProxmoxMode();
      }

      // Broadcast new settings mode to clients
      wsHandler.broadcastSettingsChanged({
        demoMode: settings.demoMode,
        pollIntervalMs: settings.pollIntervalMs,
      });

      return { success: true };
    } catch (error) {
      const msg = (error as Error).message;
      logger.error('SETTINGS', `Failed to apply settings: ${msg}`);

      // Fallback to demo mode
      try {
        config.demoMode = true;
        startDemoMode();
      } catch {
        // Critical failure
      }

      return { success: false, error: msg };
    }
  });

  // Initial startup
  if (config.demoMode) {
    startDemoMode();
  } else {
    try {
      await startProxmoxMode();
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
      stopCurrentMode();
      wsHandler.disconnectAll();
      await wsHandler.close();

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
