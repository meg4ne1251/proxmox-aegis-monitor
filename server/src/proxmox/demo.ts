// server/src/proxmox/demo.ts — Demo mode data generator
import type { MetricsUpdate, HostMetrics, GuestMetrics } from '@shared/types';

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
