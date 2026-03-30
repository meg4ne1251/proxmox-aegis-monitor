// server/src/websocket/handler.ts
import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { Config } from '../config';
import { logger } from '../utils/logger';
import type { MetricsUpdate, ConnectionStatus, LicenseInfo, LogEntry } from '@shared/types';

export class WebSocketHandler {
  private io: Server;
  private config: Config;

  constructor(httpServer: HttpServer, config: Config) {
    this.config = config;
    this.io = new Server(httpServer, {
      cors: {
        origin: config.corsOrigin,
        methods: ['GET', 'POST'],
      },
      transports: ['websocket', 'polling'],
    });

    this.setupAuth();
    this.setupConnectionHandler();
  }

  private setupAuth(): void {
    this.io.use((socket, next) => {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication required'));
      }

      try {
        const decoded = jwt.verify(token, this.config.jwtSecret, {
          algorithms: ['HS256'],
        }) as { username: string; exp: number };
        (socket as Socket & { userData: { username: string; exp: number } }).userData = {
          username: decoded.username,
          exp: decoded.exp,
        };
        next();
      } catch {
        next(new Error('Invalid token'));
      }
    });
  }

  private setupConnectionHandler(): void {
    this.io.on('connection', (socket: Socket) => {
      const userData = (socket as Socket & { userData?: { username: string; exp: number } }).userData;
      logger.info('WEBSOCKET', `Client connected: ${userData?.username || 'unknown'}`);

      // Send current license status to newly connected client
      if (this.initialLicenseInfo) {
        socket.emit('license:status', this.initialLicenseInfo);
      }

      socket.on('disconnect', (reason) => {
        logger.info('WEBSOCKET', `Client disconnected: ${reason}`);
      });
    });
  }

  broadcastMetrics(data: MetricsUpdate): void {
    // Check JWT expiry for each connected socket before emitting
    for (const [, socket] of this.io.sockets.sockets) {
      const userData = (socket as Socket & { userData?: { username: string; exp: number } }).userData;
      if (userData && userData.exp * 1000 < Date.now()) {
        logger.info('WEBSOCKET', `JWT expired for user ${userData.username}, disconnecting`);
        socket.emit('sg3d:auth_expired');
        socket.disconnect(true);
      } else {
        socket.emit('metrics:update', data);
      }
    }
  }

  broadcastConnectionStatus(status: ConnectionStatus): void {
    this.io.emit('connection:status', status);
  }

  broadcastLogs(logs: LogEntry[]): void {
    if (logs.length > 0) {
      this.io.emit('logs:update', logs);
    }
  }

  broadcastLicenseStatus(info: LicenseInfo): void {
    this.initialLicenseInfo = info;
    this.io.emit('license:status', info);
  }

  broadcastSettingsChanged(data: { demoMode: boolean; pollIntervalMs: number }): void {
    this.io.emit('settings:changed', data);
  }

  private initialLicenseInfo: LicenseInfo | null = null;

  sendInitialLicenseStatus(info: LicenseInfo): void {
    // Store the license info so newly connected clients receive it
    this.initialLicenseInfo = info;
  }

  disconnectAll(): void {
    this.io.disconnectSockets(true);
  }

  close(): Promise<void> {
    return new Promise((resolve) => {
      this.io.close(() => resolve());
    });
  }

  getIO(): Server {
    return this.io;
  }
}
