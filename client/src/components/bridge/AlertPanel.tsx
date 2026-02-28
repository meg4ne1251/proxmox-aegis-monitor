// client/src/components/bridge/AlertPanel.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useMetrics } from '../../hooks/useMetrics';
import { COLORS } from '../../config/constants';

export default function AlertPanel() {
  const { t } = useTranslation();
  const { alerts } = useMetrics();

  const getAlertColor = (level: string): string => {
    switch (level) {
      case 'CRITICAL': return COLORS.alertCritical;
      case 'WARNING': return COLORS.alertWarning;
      case 'INFO': return COLORS.alertInfo;
      default: return COLORS.text;
    }
  };

  return (
    <div className="alert-panel panel">
      <div className="panel-title">
        {t('bridge.alertPanel')}
        {alerts.length > 0 && (
          <span className="alert-count">{alerts.length}</span>
        )}
      </div>
      <div className="alert-list">
        {alerts.length === 0 ? (
          <div className="alert-empty">{t('bridge.noAlerts')}</div>
        ) : (
          alerts.map((alert) => (
            <div
              key={alert.id}
              className={`alert-item alert-${alert.level.toLowerCase()}`}
              style={{ color: getAlertColor(alert.level) }}
            >
              <span className="alert-message">{alert.message}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
