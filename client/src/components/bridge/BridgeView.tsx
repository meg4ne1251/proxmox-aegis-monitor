// client/src/components/bridge/BridgeView.tsx
import React from 'react';
import FleetOverview from './FleetOverview';
import TacticalMap from './TacticalMap';
import DetailPanel from './DetailPanel';
import AlertPanel from './AlertPanel';
import LogWindow from '../hud/LogWindow';

export default function BridgeView() {
  return (
    <>
      <div className="dashboard-content">
        <div className="dashboard-main">
          <FleetOverview />
          <TacticalMap />
          <DetailPanel />
        </div>
      </div>
      <div className="dashboard-bottom">
        <LogWindow />
        <AlertPanel />
      </div>
    </>
  );
}
