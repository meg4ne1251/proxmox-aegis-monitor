// server/src/proxmox/demo.ts — Demo mode data generator
import type { MetricsUpdate, HostMetrics, GuestMetrics, LogEntry, LogCategory } from '@shared/types';

const GB = 1024 * 1024 * 1024;
const MB = 1024 * 1024;

interface DemoGuestConfig {
  vmid: number;
  name: string;
  type: 'qemu' | 'lxc';
  maxcpu: number;
  maxmem: number;
  cpuCycleSec: number;
}

const DEMO_GUESTS: DemoGuestConfig[] = [
  { vmid: 100, name: 'vm-web',   type: 'qemu', maxcpu: 4, maxmem: 8 * GB,  cpuCycleSec: 45 },
  { vmid: 101, name: 'vm-db',    type: 'qemu', maxcpu: 8, maxmem: 16 * GB, cpuCycleSec: 70 },
  { vmid: 102, name: 'ct-proxy', type: 'lxc',  maxcpu: 2, maxmem: 2 * GB,  cpuCycleSec: 20 },
];

const startTime = Date.now();

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function generateDemoMetrics(): MetricsUpdate {
  const now = Date.now();
  const t = (now - startTime) / 1000; // seconds since start

  // Host metrics
  const hostCpu = clamp(Math.sin(t / 30 * 2 * Math.PI) * 0.45 + 0.5, 0, 1);
  const hostMem = 0.55 + Math.sin(t / 120 * 2 * Math.PI) * 0.1;
  const hostNetIn = Math.abs(Math.sin(t / 10 * 2 * Math.PI)) * 50 * MB;
  const hostNetOut = Math.abs(Math.cos(t / 15 * 2 * Math.PI)) * 20 * MB;

  const host: HostMetrics = {
    name: 'pve-demo',
    status: 'online',
    cpu: Math.round(hostCpu * 10000) / 100,
    cpuCores: 8,
    memoryUsed: Math.round(hostMem * 10000) / 100,
    memoryTotal: 32 * GB,
    networkIn: hostNetIn,
    networkOut: hostNetOut,
    uptime: Math.floor(t + 86400 * 3), // 3 days + running time
  };

  // Guest metrics
  const guests: GuestMetrics[] = DEMO_GUESTS.map((g) => {
    // Toggle vm-web status every 60 seconds
    let status: GuestMetrics['status'] = 'running';
    if (g.vmid === 100) {
      const cyclePos = Math.floor(t / 60) % 2;
      status = cyclePos === 1 ? 'stopped' : 'running';
    }

    const vmCpu = clamp(Math.sin(t / g.cpuCycleSec * 2 * Math.PI) * 0.4 + 0.5, 0, 1);
    const vmMem = 0.4 + Math.sin(t / (g.cpuCycleSec * 2) * 2 * Math.PI) * 0.2;
    const vmNetIn = Math.abs(Math.sin(t / g.cpuCycleSec * 2 * Math.PI)) * 10 * MB;
    const vmNetOut = Math.abs(Math.cos(t / g.cpuCycleSec * 2 * Math.PI)) * 5 * MB;

    return {
      id: `${g.type}/${g.vmid}`,
      vmid: g.vmid,
      name: g.name,
      type: g.type,
      status: status === 'stopped' ? 'stopped' : 'running',
      cpu: status === 'stopped' ? 0 : Math.round(vmCpu * 10000) / 100,
      cpuCores: g.maxcpu,
      memoryUsed: status === 'stopped' ? 0 : Math.round(vmMem * 10000) / 100,
      memoryTotal: g.maxmem,
      networkIn: status === 'stopped' ? 0 : vmNetIn,
      networkOut: status === 'stopped' ? 0 : vmNetOut,
      uptime: status === 'stopped' ? 0 : Math.floor(t + 3600),
    };
  });

  return { timestamp: now, host, guests };
}

// ============================================================
// Demo Task Log Generator
// ============================================================

let demoLogIdCounter = 0;
let lastDemoLogTime = 0;

interface DemoTaskEvent {
  type: string;
  category: LogCategory;
  messageTemplate: (time: string) => string;
  weight: number;  // relative probability
  level?: 'INFO' | 'WARNING' | 'CRITICAL';
  taskStatus?: 'ok' | 'running' | 'error';
}

const DEMO_TASK_EVENTS: DemoTaskEvent[] = [
  // VM operations
  { type: 'qmstart', category: 'vm', weight: 8, taskStatus: 'ok', messageTemplate: (t) => `${t} > vm-web started (root@pam)` },
  { type: 'qmstop', category: 'vm', weight: 5, taskStatus: 'ok', messageTemplate: (t) => `${t} > vm-web stopped (root@pam)` },
  { type: 'qmstart', category: 'vm', weight: 6, taskStatus: 'ok', messageTemplate: (t) => `${t} > vm-db started (root@pam)` },
  { type: 'qmreboot', category: 'vm', weight: 3, taskStatus: 'ok', messageTemplate: (t) => `${t} > vm-db rebooted (root@pam)` },
  { type: 'qmcreate', category: 'vm', weight: 1, taskStatus: 'ok', messageTemplate: (t) => `${t} > VM 103 created (root@pam)` },
  { type: 'qmclone', category: 'vm', weight: 1, taskStatus: 'ok', messageTemplate: (t) => `${t} > VM 104 cloned (root@pam)` },
  { type: 'qmsnapshot', category: 'vm', weight: 2, taskStatus: 'ok', messageTemplate: (t) => `${t} > vm-web snapshot taken (root@pam)` },
  { type: 'qmconfig', category: 'vm', weight: 2, taskStatus: 'ok', messageTemplate: (t) => `${t} > vm-db config changed (root@pam)` },

  // CT operations
  { type: 'vzstart', category: 'vm', weight: 4, taskStatus: 'ok', messageTemplate: (t) => `${t} > ct-proxy started (root@pam)` },
  { type: 'vzstop', category: 'vm', weight: 3, taskStatus: 'ok', messageTemplate: (t) => `${t} > ct-proxy stopped (root@pam)` },
  { type: 'vzcreate', category: 'vm', weight: 1, taskStatus: 'ok', messageTemplate: (t) => `${t} > CT 105 created (root@pam)` },

  // Backup
  { type: 'vzdump', category: 'backup', weight: 4, taskStatus: 'ok', messageTemplate: (t) => `${t} > Backup vm-web: completed` },
  { type: 'vzdump', category: 'backup', weight: 3, taskStatus: 'ok', messageTemplate: (t) => `${t} > Backup vm-db: completed` },
  { type: 'vzdump', category: 'backup', weight: 1, level: 'CRITICAL', taskStatus: 'error', messageTemplate: (t) => `${t} > Backup vm-web: failed` },
  { type: 'vzdump', category: 'backup', weight: 2, taskStatus: 'running', messageTemplate: (t) => `${t} > Backup all: in progress` },

  // Updates
  { type: 'aptupdate', category: 'update', weight: 3, taskStatus: 'ok', messageTemplate: (t) => `${t} > Package list updated (root@pam)` },
  { type: 'apt', category: 'update', weight: 2, taskStatus: 'ok', messageTemplate: (t) => `${t} > Package upgrade completed (root@pam)` },

  // Storage
  { type: 'imgcopy', category: 'storage', weight: 1, taskStatus: 'ok', messageTemplate: (t) => `${t} > Image download completed` },

  // HA
  { type: 'hamigrate', category: 'ha', weight: 1, taskStatus: 'ok', messageTemplate: (t) => `${t} > HA migrate vm-web (root@pam)` },

  // Service
  { type: 'srvrestart', category: 'task', weight: 1, taskStatus: 'ok', messageTemplate: (t) => `${t} > Service restart (root@pam)` },

  // Firewall
  { type: 'fwupdate', category: 'task', weight: 1, taskStatus: 'ok', messageTemplate: (t) => `${t} > Firewall rules updated (root@pam)` },
];

// Total weight for random selection
const totalWeight = DEMO_TASK_EVENTS.reduce((sum, e) => sum + e.weight, 0);

function pickRandomEvent(): DemoTaskEvent {
  let r = Math.random() * totalWeight;
  for (const event of DEMO_TASK_EVENTS) {
    r -= event.weight;
    if (r <= 0) return event;
  }
  return DEMO_TASK_EVENTS[0];
}

/**
 * Generate demo task logs.
 * Returns 0-2 random events per call, with a minimum interval to avoid flooding.
 */
export function generateDemoLogs(): LogEntry[] {
  const now = Date.now();

  // Minimum 8 seconds between demo log batches
  if (now - lastDemoLogTime < 8000) return [];

  // Random chance: ~40% to generate an event each poll
  if (Math.random() > 0.4) return [];

  lastDemoLogTime = now;
  const count = Math.random() > 0.7 ? 2 : 1;
  const logs: LogEntry[] = [];

  for (let i = 0; i < count; i++) {
    const event = pickRandomEvent();
    const time = new Date(now);
    const timeStr = time.toTimeString().substring(0, 8);

    logs.push({
      id: `demo-task-${now}-${++demoLogIdCounter}`,
      message: event.messageTemplate(timeStr),
      timestamp: now,
      category: event.category,
      level: event.level || 'INFO',
      taskStatus: event.taskStatus || 'ok',
    });
  }

  return logs;
}
