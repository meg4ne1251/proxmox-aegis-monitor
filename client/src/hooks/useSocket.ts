// client/src/hooks/useSocket.ts
import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useMetricsStore } from '../stores/metricsStore';
import { useLicenseStore } from '../stores/licenseStore';
import type { MetricsUpdate, ConnectionStatus, LicenseInfo, LogEntry } from '../types';
import { STORAGE_KEYS } from '../config/constants';

interface UseSocketOptions {
  token: string | null;
  onAuthExpired: () => void;
}

export function useSocket({ token, onAuthExpired }: UseSocketOptions) {
  const socketRef = useRef<Socket | null>(null);
  const updateMetrics = useMetricsStore((s) => s.updateMetrics);
  const setConnectionStatus = useMetricsStore((s) => s.setConnectionStatus);
  const addServerLogs = useMetricsStore((s) => s.addServerLogs);
  const setLicenseInfo = useLicenseStore((s) => s.setLicenseInfo);

  const reconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.connect();
    }
  }, []);

  useEffect(() => {
    if (!token) return;

    const socket = io({
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnectionStatus({ connected: true });
    });

    socket.on('disconnect', () => {
      setConnectionStatus({ connected: false });
    });

    socket.on('connect_error', () => {
      setConnectionStatus({ connected: false, error: 'TIMEOUT' });
    });

    socket.on('metrics:update', (data: MetricsUpdate) => {
      updateMetrics(data);
    });

    socket.on('logs:update', (logs: LogEntry[]) => {
      addServerLogs(logs);
    });

    socket.on('connection:status', (status: ConnectionStatus) => {
      setConnectionStatus(status);
    });

    socket.on('license:status', (info: LicenseInfo) => {
      setLicenseInfo(info);
    });

    socket.on('sg3d:auth_expired', () => {
      localStorage.removeItem(STORAGE_KEYS.token);
      onAuthExpired();
    });

    socket.on('settings:changed', (_data: { demoMode: boolean; pollIntervalMs: number }) => {
      // Settings changed notification — could be used for UI updates in the future
    });

    // Handle max reconnection attempts
    socket.io.on('reconnect_failed', () => {
      setConnectionStatus({ connected: false, error: 'TIMEOUT' });
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connect_error');
      socket.off('metrics:update');
      socket.off('logs:update');
      socket.off('connection:status');
      socket.off('license:status');
      socket.off('sg3d:auth_expired');
      socket.off('settings:changed');
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, updateMetrics, setConnectionStatus, addServerLogs, setLicenseInfo, onAuthExpired]);

  return { reconnect };
}
