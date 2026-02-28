// client/src/components/ViewToggle.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ViewMode } from '../types';

interface ViewToggleProps {
  view: ViewMode;
  onViewChange: (view: ViewMode) => void;
  isPro: boolean;
}

export default function ViewToggle({ view, onViewChange, isPro }: ViewToggleProps) {
  const { t } = useTranslation();

  return (
    <div className="view-toggle">
      <button
        className={`view-toggle-btn ${view === 'bridge' ? 'active' : ''}`}
        onClick={() => onViewChange('bridge')}
      >
        ▲ {t('view.bridge')}
      </button>
      <button
        className={`view-toggle-btn ${view === 'space' ? 'active' : ''} ${!isPro ? 'locked' : ''}`}
        onClick={() => onViewChange('space')}
      >
        {!isPro && '🔒 '}
        {t('view.space')}
        {!isPro && <span className="pro-badge">PRO</span>}
      </button>
    </div>
  );
}
