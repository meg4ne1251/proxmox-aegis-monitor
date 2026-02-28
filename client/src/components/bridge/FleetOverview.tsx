// client/src/components/bridge/FleetOverview.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useMetrics, useMetricsActions } from '../../hooks/useMetrics';
import ShipStatusPanel from './ShipStatusPanel';
import FleetFilter from './FleetFilter';

export default function FleetOverview() {
  const { t } = useTranslation();
  const { host, filteredGuests, selectedShipId } = useMetrics();
  const { selectShip } = useMetricsActions();

  return (
    <div className="fleet-overview panel">
      <div className="panel-title">{t('bridge.fleetOverview')}</div>
      <div className="fleet-list">
        {host && (
          <ShipStatusPanel
            ship={host}
            isHost={true}
            isSelected={selectedShipId === 'host'}
            onClick={() => selectShip('host')}
          />
        )}
        {filteredGuests.map((guest) => (
          <ShipStatusPanel
            key={guest.id}
            ship={guest}
            isHost={false}
            isSelected={selectedShipId === guest.id}
            onClick={() => selectShip(guest.id)}
          />
        ))}
        {!host && filteredGuests.length === 0 && (
          <div className="fleet-empty">{t('bridge.noData')}</div>
        )}
      </div>
      <FleetFilter />
    </div>
  );
}
