// shared/types.ts — Backend & Frontend shared type definitions

// ============================================================
// Metrics Types (WebSocket: metrics:update)
// ============================================================

export interface HostMetrics {
  name: string;
  status: 'online' | 'offline';
  cpu: number;          // 0-100 (%)
  cpuCores: number;     // core count (maxcpu)
  memoryUsed: number;   // 0-100 (%)
  memoryTotal: number;  // bytes
  networkIn: number;    // bytes/sec (receive rate)
  networkOut: number;   // bytes/sec (transmit rate)
  uptime: number;       // seconds
}

export interface GuestMetrics {
  id: string;           // "qemu/100" or "lxc/101"
  vmid: number;
  name: string;
  type: 'qemu' | 'lxc';
  status: 'running' | 'stopped' | 'paused';
  cpu: number;          // 0-100
  cpuCores: number;     // core count (maxcpu)
  memoryUsed: number;   // 0-100
  memoryTotal: number;  // bytes
  networkIn: number;    // bytes/sec (receive rate)
  networkOut: number;   // bytes/sec (transmit rate)
  uptime: number;       // seconds
}

export interface MetricsUpdate {
  timestamp: number;
  host: HostMetrics;
  guests: GuestMetrics[];
}

// ============================================================
// Connection Status (WebSocket: connection:status)
// ============================================================

export interface ConnectionStatus {
  connected: boolean;
  error?: 'AUTH_FAILED' | 'TIMEOUT' | 'CONNECTION_REFUSED';
  retryIn?: number;  // seconds until next retry
}

// ============================================================
// License Types
// ============================================================

export interface LicenseInfo {
  tier: 'free' | 'pro';
  features: string[];
}

export type LicenseFeature =
  | 'space_battle_view'
  | '3d_models'
  | 'post_processing';

export interface LicensePayload {
  id: string;
  type: 'pro';
  licensee: {
    email: string;
    name?: string;
  };
  features: LicenseFeature[];
  issuedAt: string;
  version: 1;
}

export interface LicenseStatusResponse {
  valid: boolean;
  tier: 'free' | 'pro';
  features: string[];
  licensee: string | null;
  activatedAt: string | null;
}

export interface LicenseActivateRequest {
  licenseKey: string;
}

export interface LicenseActivateResponse {
  success: boolean;
  tier?: 'pro';
  features?: string[];
  licensee?: string;
  error?: 'INVALID_KEY' | 'SIGNATURE_INVALID' | 'INVALID_FORMAT' | 'DECODE_ERROR';
  message?: string;
}

// ============================================================
// Auth Types
// ============================================================

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  expiresIn: number;
}

export interface AuthErrorResponse {
  error: string;
}

// ============================================================
// Alert / Log Types
// ============================================================

export type AlertLevel = 'INFO' | 'WARNING' | 'CRITICAL';

export interface Alert {
  id: string;
  level: AlertLevel;
  message: string;
  target: string;  // host name or guest id
  timestamp: number;
}

export type LogCategory =
  | 'system'       // CPU/MEM threshold, connection
  | 'vm'           // VM start / stop / create / destroy / reboot / migrate
  | 'backup'       // vzdump backup
  | 'update'       // apt update / upgrade
  | 'storage'      // storage/disk tasks
  | 'ha'           // HA related
  | 'task';        // generic proxmox task

export interface LogEntry {
  id: string;
  message: string;
  timestamp: number;
  category?: LogCategory;
  level?: AlertLevel;
  taskStatus?: 'ok' | 'running' | 'error';
}

// Server-side Proxmox task log sent via WebSocket
export interface ProxmoxTaskLog {
  upid: string;
  type: string;       // e.g. 'qmstart', 'vzdump', 'aptupdate'
  status: string;     // 'OK', running, or error message
  starttime: number;  // unix timestamp
  endtime?: number;
  user: string;
  vmid?: number;
  vmName?: string;
  node: string;
}
