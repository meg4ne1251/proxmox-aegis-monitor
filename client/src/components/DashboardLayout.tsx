// client/src/components/DashboardLayout.tsx
import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../hooks/useSocket';
import { useMetrics } from '../hooks/useMetrics';
import { useLicenseStore } from '../stores/licenseStore';
import Header from './hud/Header';
import BridgeView from './bridge/BridgeView';
import ConnectionStatusBanner from './hud/ConnectionStatus';
import AlertOverlay from './hud/AlertOverlay';
import { STORAGE_KEYS } from '../config/constants';
import type { ViewMode } from '../types';

export default function DashboardLayout() {
  const navigate = useNavigate();
  const { token, logout } = useAuth();
  const { connectionState } = useMetrics();
  const fetchLicenseStatus = useLicenseStore((s) => s.fetchLicenseStatus);

  const [view, setView] = useState<ViewMode>(() => {
    const stored = localStorage.getItem(STORAGE_KEYS.view);
    return (stored === 'space' ? 'space' : 'bridge') as ViewMode;
  });

  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  const onAuthExpired = useCallback(() => {
    logout();
    navigate('/login', { replace: true });
  }, [logout, navigate]);

  const { reconnect } = useSocket({ token, onAuthExpired });

  // Fetch license status on mount
  React.useEffect(() => {
    fetchLicenseStatus();
  }, [fetchLicenseStatus]);

  const handleViewChange = (newView: ViewMode) => {
    if (newView === 'space') {
      setShowUpgradeModal(true);
      return;
    }
    setView(newView);
    localStorage.setItem(STORAGE_KEYS.view, newView);
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const host = useMetrics().host;
  const isOverloaded = host ? host.cpu >= 90 : false;

  return (
    <div className="dashboard">
      <Header
        view={view}
        onViewChange={handleViewChange}
        onLogout={handleLogout}
        showUpgradeModal={showUpgradeModal}
        onCloseUpgradeModal={() => setShowUpgradeModal(false)}
      />

      {connectionState === 'disconnected' && (
        <ConnectionStatusBanner onReconnect={reconnect} />
      )}

      {isOverloaded && <AlertOverlay />}

      <BridgeView />
    </div>
  );
}
