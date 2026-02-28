// client/src/types/index.ts
// Re-export all shared types
export type {
  HostMetrics,
  GuestMetrics,
  MetricsUpdate,
  ConnectionStatus,
  LicenseInfo,
  LicenseFeature,
  LicensePayload,
  LicenseStatusResponse,
  LicenseActivateRequest,
  LicenseActivateResponse,
  LoginRequest,
  LoginResponse,
  AuthErrorResponse,
  AlertLevel,
  Alert,
  LogEntry,
  LogCategory,
  ProxmoxTaskLog,
} from '@shared/types';

// ============================================================
// Frontend-only types
// ============================================================

export interface FilterState {
  searchText: string;
  showStopped: boolean;
}

export type ViewMode = 'bridge' | 'space';

export type ConnectionState = 'connected' | 'connecting' | 'disconnected';
