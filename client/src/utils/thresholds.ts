// client/src/utils/thresholds.ts
import { THRESHOLDS, COLORS } from '../config/constants';

export type StatusLevel = 'nominal' | 'elevated' | 'warning' | 'critical';

export function getStatusLevel(value: number, type: 'cpu' | 'memory'): StatusLevel {
  const t = THRESHOLDS[type];
  if (value >= t.critical) return 'critical';
  if (value >= t.warning) return 'warning';
  if (value >= t.elevated) return 'elevated';
  return 'nominal';
}

export function getStatusColor(level: StatusLevel): string {
  switch (level) {
    case 'nominal': return COLORS.nominal;
    case 'elevated': return COLORS.elevated;
    case 'warning': return COLORS.warning;
    case 'critical': return COLORS.critical;
  }
}

export function getValueColor(value: number, type: 'cpu' | 'memory'): string {
  return getStatusColor(getStatusLevel(value, type));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const k = 1024;
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  const val = bytes / Math.pow(k, i);
  return `${val.toFixed(val < 10 ? 2 : 1)} ${units[i]}`;
}

export function formatBytesPerSec(bytesPerSec: number): string {
  return `${formatBytes(bytesPerSec)}/s`;
}

export function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}
