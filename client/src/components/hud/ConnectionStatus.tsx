// client/src/components/hud/ConnectionStatus.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useMetrics } from '../../hooks/useMetrics';

interface ConnectionStatusBannerProps {
  onReconnect: () => void;
}

export default function ConnectionStatusBanner({ onReconnect }: ConnectionStatusBannerProps) {
  const { t } = useTranslation();
  const { connectionError } = useMetrics();

  const getErrorMessage = () => {
    switch (connectionError) {
      case 'AUTH_FAILED': return 'AUTH FAILED';
      case 'CONNECTION_REFUSED': return t('alert.signalLost');
      case 'TIMEOUT': return t('alert.reconnecting');
      default: return t('alert.signalLost');
    }
  };

  return (
    <div className="connection-overlay">
      <div className="connection-banner">
        <span className="signal-lost">{getErrorMessage()}</span>
        <span style={{ color: '#8080A0', fontSize: '11px' }}>
          {t('alert.manualReconnect')}
        </span>
        <button className="reconnect-btn" onClick={onReconnect}>
          {t('alert.reconnect')}
        </button>
      </div>
    </div>
  );
}
