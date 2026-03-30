// client/src/stores/metricsStore.ts
import { create } from 'zustand';
import type { HostMetrics, GuestMetrics, MetricsUpdate, ConnectionStatus, Alert, AlertLevel, LogEntry, LogCategory, FilterState, ConnectionState } from '../types';
import { THRESHOLDS, LIMITS, STORAGE_KEYS } from '../config/constants';

function loadFilterState(): FilterState {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.filter);
    if (stored) {
      const parsed = JSON.parse(stored);
      return {
        searchText: parsed.searchText ?? '',
        showStopped: parsed.showStopped ?? true,
      };
    }
  } catch { /* ignore */ }
  return { searchText: '', showStopped: true };
}

interface PrevState {
  cpuLevel: Record<string, 'normal' | 'warning' | 'critical'>;
  memLevel: Record<string, 'normal' | 'warning' | 'critical'>;
  guestStatus: Record<string, string>;
}

let idCounter = 0;
function genId(): string {
  return `${Date.now()}-${++idCounter}`;
}

interface MetricsStore {
  // Data
  host: HostMetrics | null;
  guests: GuestMetrics[];
  timestamp: number;

  // Connection
  connectionState: ConnectionState;
  connectionError: ConnectionStatus['error'] | null;
  retryIn: number | null;

  // Alerts & Logs
  alerts: Alert[];
  logs: LogEntry[];

  // Filter
  filterState: FilterState;

  // Selection
  selectedShipId: string | null; // 'host' or guest id like 'qemu/100'

  // Previous state for edge detection
  _prevState: PrevState;

  // Actions
  updateMetrics: (data: MetricsUpdate) => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  addServerLogs: (logs: LogEntry[]) => void;
  setFilter: (filter: Partial<FilterState>) => void;
  selectShip: (id: string | null) => void;
  resetFilter: () => void;
}

function getCpuAlertLevel(cpu: number): 'normal' | 'warning' | 'critical' {
  if (cpu >= THRESHOLDS.alert.cpuCritical) return 'critical';
  if (cpu >= THRESHOLDS.alert.cpuWarning) return 'warning';
  return 'normal';
}

function getMemAlertLevel(mem: number): 'normal' | 'warning' | 'critical' {
  if (mem >= THRESHOLDS.alert.memCritical) return 'critical';
  if (mem >= THRESHOLDS.alert.memWarning) return 'warning';
  return 'normal';
}

export const useMetricsStore = create<MetricsStore>((set, get) => ({
  host: null,
  guests: [],
  timestamp: 0,
  connectionState: 'connecting',
  connectionError: null,
  retryIn: null,
  alerts: [],
  logs: [],
  filterState: loadFilterState(),
  selectedShipId: null,
  _prevState: { cpuLevel: {}, memLevel: {}, guestStatus: {} },

  updateMetrics: (data: MetricsUpdate) => {
    const state = get();
    const prevState = state._prevState;
    const newAlerts: Alert[] = [];
    const newLogs: LogEntry[] = [];
    const now = data.timestamp;

    // Helper to add alert
    const addAlert = (level: AlertLevel, message: string, target: string) => {
      newAlerts.push({ id: genId(), level, message, target, timestamp: now });
    };
    const addLog = (message: string, category: LogCategory = 'system') => {
      const time = new Date(now);
      const timeStr = time.toTimeString().substring(0, 8);
      newLogs.push({ id: genId(), message: `${timeStr} > ${message}`, timestamp: now, category, level: 'INFO' });
    };

    // Process host
    const hostKey = 'host';
    const hostCpuLevel = getCpuAlertLevel(data.host.cpu);
    const hostMemLevel = getMemAlertLevel(data.host.memoryUsed);
    const prevHostCpuLevel = prevState.cpuLevel[hostKey] || 'normal';
    const prevHostMemLevel = prevState.memLevel[hostKey] || 'normal';

    // CPU edge detection
    if (hostCpuLevel !== prevHostCpuLevel) {
      if (hostCpuLevel === 'warning' && prevHostCpuLevel === 'normal') {
        addLog(`${data.host.name} CPU > ${THRESHOLDS.alert.cpuWarning}%: ${data.host.cpu.toFixed(1)}%`);
      } else if (hostCpuLevel === 'critical') {
        addLog(`${data.host.name} CPU CRITICAL: ${data.host.cpu.toFixed(1)}%`);
      } else if (hostCpuLevel === 'normal' && prevHostCpuLevel !== 'normal') {
        addLog(`${data.host.name} CPU recovered`);
      }
    }

    // MEM edge detection
    if (hostMemLevel !== prevHostMemLevel) {
      if (hostMemLevel === 'warning' && prevHostMemLevel === 'normal') {
        addLog(`${data.host.name} MEM > ${THRESHOLDS.alert.memWarning}%: ${data.host.memoryUsed.toFixed(1)}%`);
      } else if (hostMemLevel === 'critical') {
        addLog(`${data.host.name} MEM CRITICAL: ${data.host.memoryUsed.toFixed(1)}%`);
      } else if (hostMemLevel === 'normal' && prevHostMemLevel !== 'normal') {
        addLog(`${data.host.name} MEM recovered`);
      }
    }

    // Current alerts for host
    if (hostCpuLevel === 'critical') addAlert('CRITICAL', `🔴 ${data.host.name} CPU CRITICAL: ${data.host.cpu.toFixed(1)}%`, hostKey);
    else if (hostCpuLevel === 'warning') addAlert('WARNING', `⚠ ${data.host.name} CPU HIGH: ${data.host.cpu.toFixed(1)}%`, hostKey);
    if (hostMemLevel === 'critical') addAlert('CRITICAL', `🔴 ${data.host.name} MEM CRITICAL: ${data.host.memoryUsed.toFixed(1)}%`, hostKey);
    else if (hostMemLevel === 'warning') addAlert('WARNING', `⚠ ${data.host.name} MEM HIGH: ${data.host.memoryUsed.toFixed(1)}%`, hostKey);

    const newPrevCpu: Record<string, 'normal' | 'warning' | 'critical'> = { [hostKey]: hostCpuLevel };
    const newPrevMem: Record<string, 'normal' | 'warning' | 'critical'> = { [hostKey]: hostMemLevel };
    const newPrevStatus: Record<string, string> = {};

    // Process guests
    for (const guest of data.guests) {
      const guestCpuLevel = getCpuAlertLevel(guest.cpu);
      const guestMemLevel = getMemAlertLevel(guest.memoryUsed);
      const prevGuestCpuLevel = prevState.cpuLevel[guest.id] || 'normal';
      const prevGuestMemLevel = prevState.memLevel[guest.id] || 'normal';
      const prevGuestStatus = prevState.guestStatus[guest.id];

      // CPU edge detection
      if (guestCpuLevel !== prevGuestCpuLevel) {
        if (guestCpuLevel === 'warning' && prevGuestCpuLevel === 'normal') {
          addLog(`${guest.name} CPU > ${THRESHOLDS.alert.cpuWarning}%: ${guest.cpu.toFixed(1)}%`);
        } else if (guestCpuLevel === 'critical') {
          addLog(`${guest.name} CPU CRITICAL: ${guest.cpu.toFixed(1)}%`);
        } else if (guestCpuLevel === 'normal' && prevGuestCpuLevel !== 'normal') {
          addLog(`${guest.name} CPU recovered`);
        }
      }

      // MEM edge detection
      if (guestMemLevel !== prevGuestMemLevel) {
        if (guestMemLevel === 'warning' && prevGuestMemLevel === 'normal') {
          addLog(`${guest.name} MEM > ${THRESHOLDS.alert.memWarning}%: ${guest.memoryUsed.toFixed(1)}%`);
        } else if (guestMemLevel === 'critical') {
          addLog(`${guest.name} MEM CRITICAL: ${guest.memoryUsed.toFixed(1)}%`);
        } else if (guestMemLevel === 'normal' && prevGuestMemLevel !== 'normal') {
          addLog(`${guest.name} MEM recovered`);
        }
      }

      // Status change detection
      if (prevGuestStatus !== undefined && prevGuestStatus !== guest.status) {
        if (guest.status === 'running') {
          addLog(`${guest.name} started`, 'vm');
        } else if (guest.status === 'stopped') {
          addLog(`${guest.name} went offline`, 'vm');
          addAlert('INFO', `ℹ ${guest.name} WENT OFFLINE`, guest.id);
        } else if (guest.status === 'paused') {
          addLog(`${guest.name} paused`, 'vm');
        }
      }

      // Current alerts for guest
      if (guestCpuLevel === 'critical') addAlert('CRITICAL', `🔴 ${guest.name} CPU CRITICAL: ${guest.cpu.toFixed(1)}%`, guest.id);
      else if (guestCpuLevel === 'warning') addAlert('WARNING', `⚠ ${guest.name} CPU HIGH: ${guest.cpu.toFixed(1)}%`, guest.id);
      if (guestMemLevel === 'critical') addAlert('CRITICAL', `🔴 ${guest.name} MEM CRITICAL: ${guest.memoryUsed.toFixed(1)}%`, guest.id);
      else if (guestMemLevel === 'warning') addAlert('WARNING', `⚠ ${guest.name} MEM HIGH: ${guest.memoryUsed.toFixed(1)}%`, guest.id);

      newPrevCpu[guest.id] = guestCpuLevel;
      newPrevMem[guest.id] = guestMemLevel;
      newPrevStatus[guest.id] = guest.status;
    }

    set({
      host: data.host,
      guests: data.guests,
      timestamp: data.timestamp,
      connectionState: 'connected',
      connectionError: null,
      alerts: newAlerts.slice(0, LIMITS.maxAlerts),
      logs: [...newLogs, ...state.logs].slice(0, LIMITS.maxLogs),
      _prevState: { cpuLevel: newPrevCpu, memLevel: newPrevMem, guestStatus: newPrevStatus },
    });
  },

  setConnectionStatus: (status: ConnectionStatus) => {
    const state = get();
    if (!status.connected) {
      let updatedLogs = state.logs;
      if (state.connectionState === 'connected') {
        const now = Date.now();
        const time = new Date(now).toTimeString().substring(0, 8);
        updatedLogs = [{ id: genId(), message: `${time} > Connection lost`, timestamp: now, category: 'system' as LogCategory, level: 'CRITICAL' as AlertLevel }, ...state.logs];
      }
      set({
        connectionState: 'disconnected',
        connectionError: status.error || null,
        retryIn: status.retryIn || null,
        logs: updatedLogs.slice(0, LIMITS.maxLogs),
        alerts: [
          { id: genId(), level: 'CRITICAL' as const, message: '🔴 SIGNAL LOST', target: 'system', timestamp: Date.now() },
          ...state.alerts.filter(a => a.target !== 'system'),
        ].slice(0, LIMITS.maxAlerts),
      });
    } else if (state.connectionState !== 'connected') {
      const now = Date.now();
      const time = new Date(now).toTimeString().substring(0, 8);
      set({
        connectionState: 'connected',
        connectionError: null,
        retryIn: null,
        logs: [
          { id: genId(), message: `${time} > Connection restored`, timestamp: now, category: 'system' as LogCategory, level: 'INFO' as AlertLevel },
          ...state.logs,
        ].slice(0, LIMITS.maxLogs),
      });
    }
  },

  addServerLogs: (logs: LogEntry[]) => {
    const state = get();
    set({
      logs: [...logs, ...state.logs].slice(0, LIMITS.maxLogs),
    });
  },

  setFilter: (filter: Partial<FilterState>) => {
    set((state) => ({
      filterState: { ...state.filterState, ...filter },
    }));
  },

  selectShip: (id: string | null) => {
    set({ selectedShipId: id });
  },

  resetFilter: () => {
    set({ filterState: { searchText: '', showStopped: true } });
  },
}));

// Persist filter state to localStorage with debounce
let filterSaveTimeout: ReturnType<typeof setTimeout> | null = null;
useMetricsStore.subscribe((state, prevState) => {
  if (state.filterState !== prevState.filterState) {
    if (filterSaveTimeout) clearTimeout(filterSaveTimeout);
    filterSaveTimeout = setTimeout(() => {
      localStorage.setItem(STORAGE_KEYS.filter, JSON.stringify(state.filterState));
    }, 300);
  }
});
