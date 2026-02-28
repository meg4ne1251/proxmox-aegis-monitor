// client/src/components/hud/LogWindow.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useMetrics } from '../../hooks/useMetrics';

export default function LogWindow() {
  const { t } = useTranslation();
  const { logs } = useMetrics();

  return (
    <div className="log-window">
      <div className="log-title">{t('log.title')}</div>
      {logs.map((log) => (
        <div key={log.id} className="log-entry">
          {log.message}
        </div>
      ))}
    </div>
  );
}
