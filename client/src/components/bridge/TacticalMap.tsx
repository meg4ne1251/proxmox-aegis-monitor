// client/src/components/bridge/TacticalMap.tsx
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useMetrics, useMetricsActions } from '../../hooks/useMetrics';
import { COLORS, SHIP_TYPES } from '../../config/constants';
import { getValueColor } from '../../utils/thresholds';

const MAP_SIZE = 500;
const CENTER = MAP_SIZE / 2;
const HOST_ICON_SIZE = 24;
const VM_ICON_SIZE_NORMAL = 16;
const VM_ICON_SIZE_SMALL = 12;

export default function TacticalMap() {
  const { t } = useTranslation();
  const { host, filteredGuests, selectedShipId } = useMetrics();
  const { selectShip } = useMetricsActions();

  // Calculate VM positions in a fan layout below (south of) the host
  const vmPositions = useMemo(() => {
    const count = filteredGuests.length;
    if (count === 0) return [];

    const radius = MAP_SIZE * 0.30;
    // Fan range: default ±60°, expand to ±120° if > 7 VMs
    const halfAngleDeg = count > 7 ? 120 : 60;
    const halfAngle = (halfAngleDeg * Math.PI) / 180;
    const iconSize = count > 12 ? VM_ICON_SIZE_SMALL : VM_ICON_SIZE_NORMAL;
    const showLabelAlways = count <= 12;

    return filteredGuests.map((guest, i) => {
      // Distribute around the south (6 o'clock) direction
      // 0° = south (positive Y in SVG = down), spread ±halfAngle
      const angle =
        count === 1
          ? 0
          : -halfAngle + (2 * halfAngle * i) / (count - 1);
      // SVG: south = +Y, so x = sin(angle), y = cos(angle)
      const x = CENTER + radius * Math.sin(angle);
      const y = CENTER + radius * Math.cos(angle);

      return { guest, x, y, angle, iconSize, showLabelAlways };
    });
  }, [filteredGuests]);

  const radii = [MAP_SIZE * 0.15, MAP_SIZE * 0.30, MAP_SIZE * 0.45];

  return (
    <div className="tactical-map panel">
      <div className="panel-title">{t('bridge.tacticalMap')}</div>
      <div className="tactical-map-container">
        <svg
          viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}
          className="tactical-svg"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            {/* Radar sweep gradient */}
            <linearGradient id="sweepGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={COLORS.accent} stopOpacity="0" />
              <stop offset="100%" stopColor={COLORS.accent} stopOpacity="0.3" />
            </linearGradient>
          </defs>

          {/* Background grid - concentric circles */}
          {radii.map((r, i) => (
            <circle
              key={`grid-ring-${i}`}
              cx={CENTER}
              cy={CENTER}
              r={r}
              fill="none"
              stroke="#1a2a3a"
              strokeWidth="1"
            />
          ))}

          {/* Cross lines */}
          <line x1={0} y1={CENTER} x2={MAP_SIZE} y2={CENTER} stroke="#1a2a3a" strokeWidth="1" />
          <line x1={CENTER} y1={0} x2={CENTER} y2={MAP_SIZE} stroke="#1a2a3a" strokeWidth="1" />

          {/* Radar sweep */}
          <line
            x1={CENTER}
            y1={CENTER}
            x2={CENTER}
            y2={0}
            stroke={COLORS.accent}
            strokeWidth="1.5"
            opacity="0.4"
            className="radar-sweep"
          />

          {/* Connection lines from host to VMs */}
          {vmPositions.map(({ guest, x, y }) => {
            const color = guest.status === 'stopped'
              ? COLORS.offline
              : guest.status === 'paused'
              ? COLORS.standby
              : getValueColor(guest.cpu, 'cpu');
            return (
              <line
                key={`conn-${guest.id}`}
                x1={CENTER}
                y1={CENTER}
                x2={x}
                y2={y}
                stroke={color}
                strokeWidth="1"
                opacity={guest.status === 'stopped' ? 0.3 : 0.6}
              />
            );
          })}

          {/* Host (flagship) icon at center */}
          {host && (
            <g
              className={`tactical-ship ${selectedShipId === 'host' ? 'selected' : ''}`}
              onClick={() => selectShip('host')}
              style={{ cursor: 'pointer' }}
            >
              {/* Pulse ring */}
              <circle
                cx={CENTER}
                cy={CENTER}
                r={HOST_ICON_SIZE * 0.8}
                fill="none"
                stroke={COLORS.gold}
                strokeWidth="1"
                className="pulse-ring pulse-slow"
              />
              <text
                x={CENTER}
                y={CENTER}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={HOST_ICON_SIZE}
                fill={COLORS.gold}
                className="glow-text"
              >
                {SHIP_TYPES.host.icon}
              </text>
              <text
                x={CENTER}
                y={CENTER + HOST_ICON_SIZE + 4}
                textAnchor="middle"
                fontSize="11"
                fill={COLORS.text}
                fontFamily="JetBrains Mono, monospace"
              >
                {host.name}
              </text>
              <text
                x={CENTER}
                y={CENTER + HOST_ICON_SIZE + 16}
                textAnchor="middle"
                fontSize="10"
                fill={getValueColor(host.cpu, 'cpu')}
                fontFamily="JetBrains Mono, monospace"
              >
                {host.cpu.toFixed(0)}%
              </text>
            </g>
          )}

          {/* VM icons */}
          {vmPositions.map(({ guest, x, y, iconSize, showLabelAlways }) => {
            const isStopped = guest.status === 'stopped';
            const isPaused = guest.status === 'paused';
            const cpuColor = getValueColor(guest.cpu, 'cpu');
            const iconColor = isStopped ? COLORS.offline : isPaused ? COLORS.standby : cpuColor;
            const isSelected = selectedShipId === guest.id;
            const icon = SHIP_TYPES[guest.type]?.icon ?? '▽';

            // Pulse speed based on status level
            const level = guest.cpu >= 90 ? 'fast' : guest.cpu >= 75 ? 'fast' : 'slow';

            return (
              <g
                key={`vm-${guest.id}`}
                className={`tactical-ship ${isSelected ? 'selected' : ''}`}
                onClick={() => selectShip(guest.id)}
                style={{ cursor: 'pointer' }}
                opacity={isStopped ? 0.4 : isPaused ? 0.6 : 1}
              >
                {/* Pulse ring */}
                {!isStopped && (
                  <circle
                    cx={x}
                    cy={y}
                    r={iconSize * 0.8}
                    fill="none"
                    stroke={iconColor}
                    strokeWidth="1"
                    className={`pulse-ring pulse-${level}`}
                  />
                )}
                <text
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={iconSize}
                  fill={iconColor}
                  className="glow-text"
                >
                  {icon}
                </text>
                {/* Labels */}
                {showLabelAlways && (
                  <>
                    <text
                      x={x}
                      y={y + iconSize + 2}
                      textAnchor="middle"
                      fontSize="10"
                      fill={COLORS.text}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {guest.name}
                    </text>
                    <text
                      x={x}
                      y={y + iconSize + 13}
                      textAnchor="middle"
                      fontSize="9"
                      fill={cpuColor}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {guest.cpu.toFixed(0)}%
                    </text>
                  </>
                )}
                {/* Hover tooltip for dense mode */}
                {!showLabelAlways && (
                  <title>{`${guest.name} - CPU: ${guest.cpu.toFixed(1)}%`}</title>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
