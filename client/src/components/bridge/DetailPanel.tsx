// client/src/components/bridge/DetailPanel.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useMetrics } from '../../hooks/useMetrics';
import { SHIP_TYPES, COLORS } from '../../config/constants';
import { getValueColor, formatBytes, formatBytesPerSec, formatUptime } from '../../utils/thresholds';
import type { HostMetrics, GuestMetrics } from '../../types';

export default function DetailPanel() {
  const { t } = useTranslation();
  const { host, guests, selectedShipId } = useMetrics();

  // Resolve selected ship
  let ship: HostMetrics | GuestMetrics | null = null;
  let isHost = false;

  if (selectedShipId === 'host' && host) {
    ship = host;
    isHost = true;
  } else if (selectedShipId) {
    ship = guests.find((g) => g.id === selectedShipId) ?? null;
  }

  if (!ship) {
    return (
      <div className="detail-panel panel">
        <div className="panel-title">{t('bridge.detailPanel')}</div>
        <div className="detail-empty">{t('bridge.selectShip')}</div>
      </div>
    );
  }

  const guest = !isHost ? (ship as GuestMetrics) : null;
  const shipType = isHost ? 'host' : guest!.type;
  const { icon, label } = SHIP_TYPES[shipType];
  const status = isHost ? (ship as HostMetrics).status : guest!.status;
  const isStopped = status === 'stopped' || status === 'offline';
  const isPaused = !isHost && guest!.status === 'paused';
  const statusLabel = isStopped ? 'OFFLINE' : isPaused ? 'STANDBY' : 'ONLINE';
  const statusColor = isStopped ? COLORS.offline : isPaused ? COLORS.standby : COLORS.online;

  const cpuColor = getValueColor(ship.cpu, 'cpu');
  const memColor = getValueColor(ship.memoryUsed, 'memory');

  const memUsedBytes = (ship.memoryUsed / 100) * ship.memoryTotal;

  return (
    <div className="detail-panel panel">
      <div className="panel-title">{t('bridge.detailPanel')}</div>

      {/* Ship identity */}
      <div className="detail-header">
        <span className="detail-icon" style={{ color: isHost ? COLORS.gold : cpuColor }}>
          {icon}
        </span>
        <span className="detail-name">{ship.name}</span>
      </div>

      <div className="detail-meta">
        <div className="detail-row">
          <span className="detail-label">Type</span>
          <span className="detail-value">{isHost ? 'HOST' : guest!.type.toUpperCase()} {label}</span>
        </div>
        {guest && (
          <div className="detail-row">
            <span className="detail-label">VMID</span>
            <span className="detail-value">{guest.vmid}</span>
          </div>
        )}
        <div className="detail-row">
          <span className="detail-label">Status</span>
          <span className="detail-value" style={{ color: statusColor }}>{statusLabel}</span>
        </div>
      </div>

      <div className="detail-separator" />

      {/* CPU */}
      <div className="detail-section">
        <div className="detail-section-title">■ CPU</div>
        <div className="detail-row">
          <span className="detail-label">Usage</span>
          <span className="detail-value" style={{ color: cpuColor }}>{ship.cpu.toFixed(1)}%</span>
        </div>
        <div className="detail-row">
          <span className="detail-label">Cores</span>
          <span className="detail-value">{ship.cpuCores}</span>
        </div>
        <div className="progress-bar detail-progress">
          <div
            className="progress-fill"
            style={{ width: `${ship.cpu}%`, backgroundColor: cpuColor }}
          />
        </div>
      </div>

      {/* MEMORY */}
      <div className="detail-section">
        <div className="detail-section-title">■ MEMORY</div>
        <div className="detail-row">
          <span className="detail-label">Usage</span>
          <span className="detail-value" style={{ color: memColor }}>{ship.memoryUsed.toFixed(1)}%</span>
        </div>
        <div className="detail-row">
          <span className="detail-label">Used</span>
          <span className="detail-value">{formatBytes(memUsedBytes)}</span>
        </div>
        <div className="detail-row">
          <span className="detail-label">Total</span>
          <span className="detail-value">{formatBytes(ship.memoryTotal)}</span>
        </div>
        <div className="progress-bar detail-progress">
          <div
            className="progress-fill"
            style={{ width: `${ship.memoryUsed}%`, backgroundColor: memColor }}
          />
        </div>
      </div>

      {/* NETWORK */}
      <div className="detail-section">
        <div className="detail-section-title">■ NETWORK</div>
        <div className="detail-row">
          <span className="detail-label">▲ In</span>
          <span className="detail-value">{formatBytesPerSec(ship.networkIn)}</span>
        </div>
        <div className="detail-row">
          <span className="detail-label">▼ Out</span>
          <span className="detail-value">{formatBytesPerSec(ship.networkOut)}</span>
        </div>
      </div>

      <div className="detail-separator" />

      {/* Uptime */}
      <div className="detail-row">
        <span className="detail-label">Uptime</span>
        <span className="detail-value">{formatUptime(ship.uptime)}</span>
      </div>
    </div>
  );
}
