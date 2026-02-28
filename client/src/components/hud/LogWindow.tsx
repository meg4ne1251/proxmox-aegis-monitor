// client/src/components/hud/LogWindow.tsx
import { useTranslation } from 'react-i18next';
import { useMetrics } from '../../hooks/useMetrics';

const CATEGORY_ICONS: Record<string, string> = {
  system: '⚙',
  vm: '🖥',
  backup: '💾',
  update: '📦',
  storage: '💿',
  ha: '🔄',
  task: '📋',
};

const CATEGORY_COLORS: Record<string, string> = {
  system: '#00FFFF',
  vm: '#39FF14',
  backup: '#FFB000',
  update: '#8080FF',
  storage: '#FF00FF',
  ha: '#FFD700',
  task: '#8080A0',
};

export default function LogWindow() {
  const { t } = useTranslation();
  const { logs } = useMetrics();

  return (
    <div className="log-window">
      <div className="log-title">{t('log.title')}</div>
      {logs.map((log) => {
        const cat = log.category || 'system';
        const icon = CATEGORY_ICONS[cat] || '📋';
        const color = CATEGORY_COLORS[cat] || '#39FF14';
        const isError = log.taskStatus === 'error';
        const isRunning = log.taskStatus === 'running';

        return (
          <div
            key={log.id}
            className={`log-entry ${isError ? 'log-error' : ''} ${isRunning ? 'log-running' : ''}`}
            title={log.message}
          >
            <span className="log-category-badge" style={{ color }}>
              {icon}
            </span>
            <span className={isError ? 'log-text-error' : isRunning ? 'log-text-running' : ''}>
              {log.message}
            </span>
          </div>
        );
      })}
    </div>
  );
}
