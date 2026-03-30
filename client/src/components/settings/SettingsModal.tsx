// client/src/components/settings/SettingsModal.tsx
import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { STORAGE_KEYS } from '../../config/constants';

interface SettingsData {
  demoMode: boolean;
  proxmoxHost: string;
  proxmoxTokenId: string;
  proxmoxTokenSecret: string;
  proxmoxNode: string;
  proxmoxVerifySsl: boolean;
  pollIntervalMs: number;
}

interface TestResult {
  success: boolean;
  nodes?: { name: string; status: string }[];
  error?: string;
  message?: string;
}

interface SettingsModalProps {
  onClose: () => void;
}

export default function SettingsModal({ onClose }: SettingsModalProps) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const token = localStorage.getItem(STORAGE_KEYS.token);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSettings(data);
      } else {
        setError(t('settings.fetchError'));
      }
    } catch {
      setError(t('settings.fetchError'));
    } finally {
      setLoading(false);
    }
  }, [token, t]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setError(null);
    setSuccess(false);
    setTestResult(null);

    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(settings),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setSuccess(true);
        // Update local settings with response (masked secret)
        setSettings({
          demoMode: data.demoMode,
          proxmoxHost: data.proxmoxHost,
          proxmoxTokenId: data.proxmoxTokenId,
          proxmoxTokenSecret: data.proxmoxTokenSecret,
          proxmoxNode: data.proxmoxNode,
          proxmoxVerifySsl: data.proxmoxVerifySsl,
          pollIntervalMs: data.pollIntervalMs,
        });
        setTimeout(() => setSuccess(false), 3000);
      } else {
        setError(data.error || t('settings.saveError'));
      }
    } catch {
      setError(t('settings.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!settings) return;
    setTesting(true);
    setTestResult(null);
    setError(null);

    try {
      const res = await fetch('/api/settings/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          proxmoxHost: settings.proxmoxHost,
          proxmoxTokenId: settings.proxmoxTokenId,
          proxmoxTokenSecret: settings.proxmoxTokenSecret,
          proxmoxVerifySsl: settings.proxmoxVerifySsl,
        }),
      });

      const data = await res.json();
      setTestResult(data);
    } catch {
      setTestResult({ success: false, error: 'CONNECTION_ERROR' });
    } finally {
      setTesting(false);
    }
  };

  const updateField = <K extends keyof SettingsData>(key: K, value: SettingsData[K]) => {
    if (!settings) return;
    setSettings({ ...settings, [key]: value });
    setSuccess(false);
  };

  if (loading) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
          <div className="settings-loading">{t('common.loading')}</div>
        </div>
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
          <div className="settings-error">{error || 'Failed to load settings'}</div>
          <button className="settings-btn settings-btn-close" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <span className="settings-title">⚙ {t('settings.title')}</span>
          <button className="settings-close-btn" onClick={onClose}>✕</button>
        </div>

        <div className="settings-body">
          {/* Mode Toggle */}
          <div className="settings-section">
            <div className="settings-section-title">{t('settings.modeSection')}</div>
            <div className="settings-field settings-toggle-field">
              <label className="settings-label">{t('settings.demoMode')}</label>
              <button
                className={`settings-toggle ${settings.demoMode ? 'active' : ''}`}
                onClick={() => updateField('demoMode', !settings.demoMode)}
              >
                <span className="settings-toggle-knob" />
                <span className="settings-toggle-text">
                  {settings.demoMode ? t('settings.demoOn') : t('settings.demoOff')}
                </span>
              </button>
            </div>
          </div>

          {/* Proxmox Connection */}
          <div className={`settings-section ${settings.demoMode ? 'settings-disabled' : ''}`}>
            <div className="settings-section-title">{t('settings.proxmoxSection')}</div>

            <div className="settings-field">
              <label className="settings-label">{t('settings.proxmoxHost')}</label>
              <input
                className="settings-input"
                type="text"
                value={settings.proxmoxHost}
                onChange={(e) => updateField('proxmoxHost', e.target.value)}
                placeholder="https://192.168.1.100:8006"
                disabled={settings.demoMode}
              />
            </div>

            <div className="settings-field">
              <label className="settings-label">{t('settings.proxmoxTokenId')}</label>
              <input
                className="settings-input"
                type="text"
                value={settings.proxmoxTokenId}
                onChange={(e) => updateField('proxmoxTokenId', e.target.value)}
                placeholder="root@pam!monitor"
                disabled={settings.demoMode}
              />
            </div>

            <div className="settings-field">
              <label className="settings-label">{t('settings.proxmoxTokenSecret')}</label>
              <input
                className="settings-input"
                type="password"
                value={settings.proxmoxTokenSecret}
                onChange={(e) => updateField('proxmoxTokenSecret', e.target.value)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                disabled={settings.demoMode}
              />
            </div>

            <div className="settings-field-row">
              <div className="settings-field settings-field-half">
                <label className="settings-label">{t('settings.proxmoxNode')}</label>
                <input
                  className="settings-input"
                  type="text"
                  value={settings.proxmoxNode}
                  onChange={(e) => updateField('proxmoxNode', e.target.value)}
                  placeholder={t('settings.proxmoxNodePlaceholder')}
                  disabled={settings.demoMode}
                />
              </div>

              <div className="settings-field settings-field-half">
                <label className="settings-label">{t('settings.verifySsl')}</label>
                <button
                  className={`settings-toggle settings-toggle-sm ${settings.proxmoxVerifySsl ? 'active' : ''}`}
                  onClick={() => updateField('proxmoxVerifySsl', !settings.proxmoxVerifySsl)}
                  disabled={settings.demoMode}
                >
                  <span className="settings-toggle-knob" />
                  <span className="settings-toggle-text">
                    {settings.proxmoxVerifySsl ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            </div>

            {/* Test Connection Button */}
            <button
              className="settings-btn settings-btn-test"
              onClick={handleTest}
              disabled={settings.demoMode || testing || !settings.proxmoxHost}
            >
              {testing ? t('settings.testing') : t('settings.testConnection')}
            </button>

            {testResult && (
              <div className={`settings-test-result ${testResult.success ? 'success' : 'error'}`}>
                {testResult.success ? (
                  <>
                    <span className="test-icon">✓</span>
                    {t('settings.testSuccess')}
                    {testResult.nodes && (
                      <span className="test-nodes">
                        {' — '}{testResult.nodes.map(n => `${n.name} (${n.status})`).join(', ')}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <span className="test-icon">✗</span>
                    {t(`settings.testError.${testResult.error}`, { defaultValue: testResult.message || t('settings.testFailed') })}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Polling */}
          <div className="settings-section">
            <div className="settings-section-title">{t('settings.pollingSection')}</div>
            <div className="settings-field">
              <label className="settings-label">{t('settings.pollInterval')}</label>
              <div className="settings-input-group">
                <input
                  className="settings-input settings-input-number"
                  type="number"
                  min={1000}
                  max={60000}
                  step={500}
                  value={settings.pollIntervalMs}
                  onChange={(e) => updateField('pollIntervalMs', parseInt(e.target.value, 10) || 3000)}
                />
                <span className="settings-input-suffix">ms</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="settings-footer">
          {error && <div className="settings-footer-error">{error}</div>}
          {success && <div className="settings-footer-success">{t('settings.saveSuccess')}</div>}
          <div className="settings-footer-actions">
            <button className="settings-btn settings-btn-cancel" onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button
              className="settings-btn settings-btn-save"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? t('settings.saving') : t('settings.save')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
