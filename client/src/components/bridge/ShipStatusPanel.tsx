// client/src/components/bridge/ShipStatusPanel.tsx
import React from 'react';
import { getValueColor } from '../../utils/thresholds';
import { formatBytesPerSec } from '../../utils/thresholds';
import { SHIP_TYPES, COLORS } from '../../config/constants';
import type { HostMetrics, GuestMetrics } from '../../types';

interface ShipCardProps {
  ship: HostMetrics | GuestMetrics;
  isHost: boolean;
  isSelected: boolean;
  onClick: () => void;
}

export default function ShipStatusPanel({ ship, isHost, isSelected, onClick }: ShipCardProps) {
  const isGuest = !isHost;
  const guest = isGuest ? (ship as GuestMetrics) : null;
  const status = isGuest ? guest!.status : (ship as HostMetrics).status;
  const isStopped = status === 'stopped' || status === 'offline';
  const isPaused = isGuest && guest!.status === 'paused';

  const shipType = isHost ? 'host' : guest!.type;
  const { icon, label } = SHIP_TYPES[shipType];

  const statusLabel = isStopped ? 'OFFLINE' : isPaused ? 'STANDBY' : 'ONLINE';
  const statusColor = isStopped ? COLORS.offline : isPaused ? COLORS.standby : COLORS.online;

  const cpuColor = getValueColor(ship.cpu, 'cpu');
  const memColor = getValueColor(ship.memoryUsed, 'memory');

  return (
    <div
      className={`ship-card ${isHost ? 'flagship' : ''} ${isSelected ? 'selected' : ''} ${isStopped ? 'stopped' : ''} ${isPaused ? 'paused' : ''}`}
      onClick={onClick}
    >
      <div className="ship-card-header">
        <span className="ship-icon" style={{ color: isHost ? COLORS.gold : cpuColor }}>
          {icon}
        </span>
        <span className="ship-name">{ship.name}</span>
        <span className="ship-type-badge">{label}</span>
      </div>

      <div className="progress-row">
        <span className="progress-label">CPU</span>
        <div className="progress-bar">
          <div
            className="progress-fill"
            style={{ width: `${ship.cpu}%`, backgroundColor: cpuColor }}
          />
        </div>
        <span className="progress-value" style={{ color: cpuColor }}>
          {ship.cpu.toFixed(0)}%
        </span>
      </div>

      <div className="progress-row">
        <span className="progress-label">MEM</span>
        <div className="progress-bar">
          <div
            className="progress-fill"
            style={{ width: `${ship.memoryUsed}%`, backgroundColor: memColor }}
          />
        </div>
        <span className="progress-value" style={{ color: memColor }}>
          {ship.memoryUsed.toFixed(0)}%
        </span>
      </div>

      <div className="ship-network">
        <span>▲ {formatBytesPerSec(ship.networkIn)}</span>
        <span>▼ {formatBytesPerSec(ship.networkOut)}</span>
      </div>

      <div className="ship-status" style={{ color: statusColor }}>
        {statusLabel}
      </div>
    </div>
  );
}
