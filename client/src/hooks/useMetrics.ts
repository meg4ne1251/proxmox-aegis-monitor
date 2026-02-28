// client/src/hooks/useMetrics.ts
import { useMetricsStore } from '../stores/metricsStore';
import type { GuestMetrics } from '../types';

export function useMetrics() {
  const host = useMetricsStore((s) => s.host);
  const guests = useMetricsStore((s) => s.guests);
  const timestamp = useMetricsStore((s) => s.timestamp);
  const connectionState = useMetricsStore((s) => s.connectionState);
  const connectionError = useMetricsStore((s) => s.connectionError);
  const retryIn = useMetricsStore((s) => s.retryIn);
  const alerts = useMetricsStore((s) => s.alerts);
  const logs = useMetricsStore((s) => s.logs);
  const filterState = useMetricsStore((s) => s.filterState);
  const selectedShipId = useMetricsStore((s) => s.selectedShipId);

  // Filtered guests
  const filteredGuests: GuestMetrics[] = guests.filter((g) => {
    if (!filterState.showStopped && g.status === 'stopped') return false;
    if (filterState.searchText && !g.name.toLowerCase().includes(filterState.searchText.toLowerCase())) return false;
    return true;
  });

  return {
    host,
    guests,
    filteredGuests,
    timestamp,
    connectionState,
    connectionError,
    retryIn,
    alerts,
    logs,
    filterState,
    selectedShipId,
  };
}

export function useMetricsActions() {
  const setFilter = useMetricsStore((s) => s.setFilter);
  const selectShip = useMetricsStore((s) => s.selectShip);
  const resetFilter = useMetricsStore((s) => s.resetFilter);

  return { setFilter, selectShip, resetFilter };
}
