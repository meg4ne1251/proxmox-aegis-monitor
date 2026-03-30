// client/src/config/constants.ts

// ============================================================
// Color Palette
// ============================================================
export const COLORS = {
  background: '#0a0a1a',
  panelBg: '#0d1117',
  panelBorder: '#1a3a4a',
  text: '#C0D0E0',
  accent: '#00FFFF',
  magenta: '#FF00FF',
  green: '#39FF14',
  amber: '#FFB000',
  gold: '#FFD700',
  headerBorder: '#00FFFF',

  // Status colors
  nominal: '#39FF14',
  elevated: '#FFB000',
  warning: '#FF6600',
  critical: '#FF0000',

  // Ship status
  online: '#39FF14',
  offline: '#666666',
  standby: '#FFD700',

  // License
  licenseFree: '#8080A0',
  licensePro: '#FFD700',

  // Alert
  alertInfo: '#8080A0',
  alertWarning: '#FFB000',
  alertCritical: '#FF0000',
} as const;

// ============================================================
// Thresholds
// ============================================================
export const THRESHOLDS = {
  cpu: {
    elevated: 50,
    warning: 75,
    critical: 90,
  },
  memory: {
    elevated: 50,
    warning: 75,
    critical: 90,
  },
  alert: {
    cpuWarning: 80,
    cpuCritical: 90,
    memWarning: 75,
    memCritical: 90,
  },
} as const;

// ============================================================
// Layout
// ============================================================
export const LAYOUT = {
  headerHeight: 48,
  leftPanelWidth: 240,
  rightPanelWidth: 280,
} as const;

// ============================================================
// Ship Type Labels & Icons
// ============================================================
export const SHIP_TYPES = {
  host: { icon: '◆', label: 'FLAGSHIP' },
  qemu: { icon: '▽', label: 'DESTROYER' },
  lxc: { icon: '△', label: 'FRIGATE' },
} as const;

// ============================================================
// Default Features
// ============================================================
export const DEFAULT_FREE_FEATURES = ['bridge_view'] as const;

// ============================================================
// Log / Alert limits
// ============================================================
export const LIMITS = {
  maxLogs: 50,
  maxAlerts: 10,
} as const;

// ============================================================
// LocalStorage Keys
// ============================================================
export const STORAGE_KEYS = {
  token: 'sg3d_token',
  view: 'sg3d_view',
  lang: 'sg3d_lang',
  filter: 'sg3d_filter',
} as const;
