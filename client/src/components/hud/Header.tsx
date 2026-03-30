// client/src/components/hud/Header.tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMetrics } from '../../hooks/useMetrics';
import { useLicense } from '../../hooks/useLicense';
import { formatUptime } from '../../utils/thresholds';
import { STORAGE_KEYS } from '../../config/constants';
import ViewToggle from '../ViewToggle';
import LicenseBadge from '../license/LicenseBadge';
import LicenseActivation from '../license/LicenseActivation';
import UpgradePrompt from '../license/UpgradePrompt';
import SettingsModal from '../settings/SettingsModal';
import type { ViewMode } from '../../types';

interface HeaderProps {
  view: ViewMode;
  onViewChange: (view: ViewMode) => void;
  onLogout: () => void;
  showUpgradeModal: boolean;
  onCloseUpgradeModal: () => void;
}

export default function Header({ view, onViewChange, onLogout, showUpgradeModal, onCloseUpgradeModal }: HeaderProps) {
  const { t, i18n } = useTranslation();
  const { host } = useMetrics();
  const { isPro } = useLicense();
  const [showLicenseModal, setShowLicenseModal] = useState(false);
  const [showActivation, setShowActivation] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const isOverloaded = host ? host.cpu >= 90 : false;

  const toggleLang = () => {
    const newLang = i18n.language === 'ja' ? 'en' : 'ja';
    i18n.changeLanguage(newLang);
    localStorage.setItem(STORAGE_KEYS.lang, newLang);
  };

  const handleUpgradeEnterKey = () => {
    onCloseUpgradeModal();
    setShowActivation(true);
  };

  return (
    <>
      <header className={`header ${isOverloaded ? 'overload' : ''}`}>
        <div className="header-left">
          <span className="header-title glow-cyan">{t('header.title')}</span>
        </div>

        <div className="header-center">
          {host && (
            <>
              <span className="header-fleet">
                {t('header.fleet')}: {host.name.toUpperCase()}
              </span>
              <span className="header-uptime">
                {t('header.uptime')}: {formatUptime(host.uptime)}
              </span>
            </>
          )}
        </div>

        <div className="header-right">
          <ViewToggle view={view} onViewChange={onViewChange} isPro={isPro} />
          <LicenseBadge onClick={() => setShowLicenseModal(true)} />
          <button className="settings-header-btn" onClick={() => setShowSettings(true)} title="Settings">
            ⚙
          </button>
          <button className="lang-toggle" onClick={toggleLang}>
            {i18n.language === 'ja' ? 'EN' : 'JA'}
          </button>
          <button className="logout-btn" onClick={onLogout} title="Logout">
            ⏻
          </button>
        </div>
      </header>

      {showUpgradeModal && (
        <UpgradePrompt
          onClose={onCloseUpgradeModal}
          onEnterKey={handleUpgradeEnterKey}
        />
      )}

      {(showLicenseModal || showActivation) && (
        <LicenseActivation
          onClose={() => {
            setShowLicenseModal(false);
            setShowActivation(false);
          }}
        />
      )}

      {showSettings && (
        <SettingsModal onClose={() => setShowSettings(false)} />
      )}
    </>
  );
}
