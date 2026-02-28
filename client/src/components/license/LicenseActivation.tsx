// client/src/components/license/LicenseActivation.tsx
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLicenseStore } from '../../stores/licenseStore';

interface LicenseActivationProps {
  onClose: () => void;
}

export default function LicenseActivation({ onClose }: LicenseActivationProps) {
  const { t } = useTranslation();
  const activateLicense = useLicenseStore((s) => s.activateLicense);
  const [key, setKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!key.trim()) return;

    setLoading(true);
    setError('');

    try {
      const result = await activateLicense(key.trim());
      if (result.success) {
        setSuccess(true);
      } else {
        setError(result.message || result.error || t('license.activationFailed'));
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('license.activationFailed');
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="license-activation" onClick={(e) => e.stopPropagation()}>
          <button className="modal-close" onClick={onClose}>✕</button>
          <div className="activation-success">
            <div className="success-icon">✓</div>
            <h2>{t('license.activationSuccess')}</h2>
            <p className="success-message">{t('license.activationSuccessMessage')}</p>
            <div className="env-instruction">
              <p className="env-instruction-title">{t('license.envInstruction')}</p>
              <code className="env-code">LICENSE_KEY={key}</code>
              <p className="env-instruction-note">{t('license.envInstructionNote')}</p>
            </div>
            <button className="btn btn-primary" onClick={onClose}>
              {t('common.close')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="license-activation" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>✕</button>
        <h2 className="activation-title">{t('license.activateTitle')}</h2>
        <p className="activation-description">{t('license.activateDescription')}</p>

        <form onSubmit={handleSubmit}>
          <div className="activation-input-group">
            <label htmlFor="license-key">{t('license.keyLabel')}</label>
            <input
              id="license-key"
              type="text"
              className="activation-input"
              placeholder="SG3D-PRO-..."
              value={key}
              onChange={(e) => setKey(e.target.value)}
              disabled={loading}
              autoFocus
            />
          </div>

          {error && <div className="activation-error">{error}</div>}

          <div className="activation-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || !key.trim()}
            >
              {loading ? t('common.loading') : t('license.activate')}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={loading}
            >
              {t('common.cancel')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
