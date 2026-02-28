// client/src/components/bridge/FleetFilter.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useMetricsActions, useMetrics } from '../../hooks/useMetrics';

export default function FleetFilter() {
  const { t } = useTranslation();
  const { filterState } = useMetrics();
  const { setFilter, resetFilter } = useMetricsActions();

  return (
    <div className="fleet-filter">
      <input
        type="text"
        className="filter-search"
        placeholder={t('filter.searchPlaceholder')}
        value={filterState.searchText}
        onChange={(e) => setFilter({ searchText: e.target.value })}
      />
      <label className="filter-toggle">
        <input
          type="checkbox"
          checked={filterState.showStopped}
          onChange={(e) => setFilter({ showStopped: e.target.checked })}
        />
        <span>{t('filter.showStopped')}</span>
      </label>
      {(filterState.searchText || !filterState.showStopped) && (
        <button className="filter-reset" onClick={resetFilter}>
          {t('filter.reset')}
        </button>
      )}
    </div>
  );
}
