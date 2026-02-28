// client/src/components/license/UpgradePrompt.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';

interface UpgradePromptProps {
  onClose: () => void;
  onActivate: () => void;
}

const PURCHASE_URL = import.meta.env.VITE_PURCHASE_URL || '#';

export default function UpgradePrompt({ onClose, onActivate }: UpgradePromptProps) {
  const { t } = useTranslation();

  const features = [
    t('license.feature3d'),
    t('license.featureModels'),
    t('license.featureEffects'),
  ];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="upgrade-prompt" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>✕</button>

        <h2 className="upgrade-title">{t('license.upgradeToPro')}</h2>
        <p className="upgrade-description">{t('license.upgradeDescription')}</p>

        <ul className="upgrade-features">
          {features.map((f, i) => (
            <li key={i} className="upgrade-feature-item">
              <span className="feature-check">✓</span>
              {f}
            </li>
          ))}
        </ul>

        <div className="upgrade-actions">
          <a
            href={PURCHASE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary upgrade-purchase"
          >
            {t('license.purchase')}
          </a>
          <button
            className="btn btn-secondary upgrade-activate"
            onClick={onActivate}
          >
            {t('license.enterKey')}
          </button>
        </div>
      </div>
    </div>
  );
}
