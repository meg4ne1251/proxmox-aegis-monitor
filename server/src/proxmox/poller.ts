// server/src/proxmox/poller.ts
import { Config } from '../config';
import { ProxmoxClient, AuthError } from './client';
import { logger } from '../utils/logger';
import type { HostMetrics, GuestMetrics, MetricsUpdate, ConnectionStatus, LogEntry, LogCategory } from '@shared/types';
import type { ProxmoxTaskItem } from './types';

interface NetworkPrevious {
  netin: number;
  netout: number;
  timestamp: number;
}

export class ProxmoxPoller {
  private client: ProxmoxClient;
  private config: Config;
  private nodeName: string = '';
  private running = false;
  private timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  private onMetrics: ((data: MetricsUpdate) => void) | null = null;
  private onConnectionStatus: ((status: ConnectionStatus) => void) | null = null;
  private onLogs: ((logs: LogEntry[]) => void) | null = null;

  // Network rate tracking
  private hostNetPrev: NetworkPrevious | null = null;
  private guestNetPrev: Map<string, NetworkPrevious> = new Map();

  // Task tracking — keep seen UPIDs to detect new tasks
  private seenTaskUpids: Set<string> = new Set();
  private taskInitialized = false;
  private idCounter = 0;

  // Guest name cache for task log messages
  private guestNameCache: Map<number, string> = new Map();

  constructor(config: Config) {
    this.config = config;
    this.client = new ProxmoxClient(config);
  }

  setOnMetrics(cb: (data: MetricsUpdate) => void): void {
    this.onMetrics = cb;
  }

  setOnConnectionStatus(cb: (status: ConnectionStatus) => void): void {
    this.onConnectionStatus = cb;
  }

  setOnLogs(cb: (logs: LogEntry[]) => void): void {
    this.onLogs = cb;
  }

  async initialize(): Promise<void> {
    const nodes = await this.client.getNodes();

    if (this.config.proxmoxNode) {
      const found = nodes.find(n => n.node === this.config.proxmoxNode);
      if (!found) {
        logger.error('POLLER', `Specified node "${this.config.proxmoxNode}" not found. Available nodes: ${nodes.map(n => n.node).join(', ')}`);
        process.exit(1);
      }
      this.nodeName = this.config.proxmoxNode;
    } else {
      if (nodes.length === 0) {
        logger.error('POLLER', 'No nodes found in Proxmox cluster');
        process.exit(1);
      }
      this.nodeName = nodes[0].node;
    }

    logger.info('POLLER', `Monitoring node: ${this.nodeName}`);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    logger.info('POLLER', `Starting polling every ${this.config.pollIntervalMs}ms`);
    this.poll();
  }

  stop(): void {
    this.running = false;
    if (this.timeoutHandle) {
      clearTimeout(this.timeoutHandle);
      this.timeoutHandle = null;
    }
    logger.info('POLLER', 'Polling stopped');
  }

  private async poll(): Promise<void> {
    if (!this.running) return;

    try {
      const data = await this.pollNode(this.nodeName);
      if (this.onMetrics) {
        this.onMetrics(data);
      }
      if (this.onConnectionStatus) {
        this.onConnectionStatus({ connected: true });
      }

      // Update guest name cache from metrics
      for (const guest of data.guests) {
        this.guestNameCache.set(guest.vmid, guest.name);
      }

      // Poll tasks for system log
      try {
        const newLogs = await this.pollTasks(this.nodeName);
        if (newLogs.length > 0 && this.onLogs) {
          this.onLogs(newLogs);
        }
      } catch (taskErr) {
        logger.warn('POLLER', `Task polling error (non-fatal): ${(taskErr as Error).message}`);
      }
    } catch (error) {
      const err = error as Error;
      logger.error('POLLER', `Polling error: ${err.message}`);

      if (this.onConnectionStatus) {
        let errorType: ConnectionStatus['error'] = 'TIMEOUT';
        if (error instanceof AuthError) {
          errorType = 'AUTH_FAILED';
        } else if (err.message.includes('ECONNREFUSED')) {
          errorType = 'CONNECTION_REFUSED';
        }
        this.onConnectionStatus({
          connected: false,
          error: errorType,
          retryIn: Math.round(this.config.pollIntervalMs / 1000),
        });
      }
    }

    // Sequential execution: schedule next poll after completion
    if (this.running) {
      this.timeoutHandle = setTimeout(() => this.poll(), this.config.pollIntervalMs);
    }
  }

  async pollNode(nodeName: string): Promise<MetricsUpdate> {
    const now = Date.now();

    // Fetch all data in parallel
    const [nodeList, nodeStatus, qemuVMs, lxcContainers] = await Promise.all([
      this.client.getNodes(),
      this.client.getNodeStatus(nodeName),
      this.client.getQemuVMs(nodeName),
      this.client.getLxcContainers(nodeName),
    ]);

    const nodeInfo = nodeList.find(n => n.node === nodeName);

    // Calculate host network rates
    const hostNetRates = this.calculateNetworkRate(
      'host',
      nodeStatus.netin ?? 0,
      nodeStatus.netout ?? 0,
      now
    );

    const host: HostMetrics = {
      name: nodeName,
      status: nodeInfo?.status === 'online' ? 'online' : 'offline',
      cpu: Math.round((nodeInfo?.cpu ?? 0) * 10000) / 100,
      cpuCores: nodeInfo?.maxcpu ?? 0,
      memoryUsed: nodeInfo?.maxmem
        ? Math.round(((nodeInfo.mem ?? 0) / nodeInfo.maxmem) * 10000) / 100
        : 0,
      memoryTotal: nodeInfo?.maxmem ?? 0,
      networkIn: hostNetRates.inRate,
      networkOut: hostNetRates.outRate,
      uptime: nodeInfo?.uptime ?? 0,
    };

    // Process guests (QEMU + LXC)
    const guests: GuestMetrics[] = [
      ...qemuVMs.map(vm => this.mapGuest(vm, 'qemu', now)),
      ...lxcContainers.map(ct => this.mapGuest(ct, 'lxc', now)),
    ];

    return { timestamp: now, host, guests };
  }

  private mapGuest(
    raw: { vmid: number; name: string; status: string; cpu: number; maxcpu: number; mem: number; maxmem: number; uptime: number; netin: number; netout: number },
    type: 'qemu' | 'lxc',
    now: number
  ): GuestMetrics {
    const id = `${type}/${raw.vmid}`;
    const netRates = this.calculateNetworkRate(id, raw.netin ?? 0, raw.netout ?? 0, now);

    return {
      id,
      vmid: raw.vmid,
      name: raw.name || `${type}-${raw.vmid}`,
      type,
      status: (raw.status as GuestMetrics['status']) || 'stopped',
      cpu: Math.round((raw.cpu ?? 0) * 10000) / 100,
      cpuCores: raw.maxcpu ?? 0,
      memoryUsed: raw.maxmem ? Math.round(((raw.mem ?? 0) / raw.maxmem) * 10000) / 100 : 0,
      memoryTotal: raw.maxmem ?? 0,
      networkIn: netRates.inRate,
      networkOut: netRates.outRate,
      uptime: raw.uptime ?? 0,
    };
  }

  private calculateNetworkRate(
    key: string,
    netin: number,
    netout: number,
    now: number
  ): { inRate: number; outRate: number } {
    const mapKey = key === 'host' ? '__host__' : key;
    const prev = key === 'host' ? this.hostNetPrev : this.guestNetPrev.get(mapKey);

    let inRate = 0;
    let outRate = 0;

    if (prev) {
      const elapsed = (now - prev.timestamp) / 1000;
      if (elapsed > 0) {
        const inDiff = netin - prev.netin;
        const outDiff = netout - prev.netout;

        // Counter reset/overflow protection
        if (inDiff >= 0) {
          inRate = inDiff / elapsed;
        }
        if (outDiff >= 0) {
          outRate = outDiff / elapsed;
        }
      }
    }

    const newPrev: NetworkPrevious = { netin, netout, timestamp: now };
    if (key === 'host') {
      this.hostNetPrev = newPrev;
    } else {
      this.guestNetPrev.set(mapKey, newPrev);
    }

    return { inRate, outRate };
  }

  // ============================================================
  // Task Polling — Proxmox system events
  // ============================================================

  private genId(): string {
    return `task-${Date.now()}-${++this.idCounter}`;
  }

  async pollTasks(nodeName: string): Promise<LogEntry[]> {
    const tasks = await this.client.getTasks(nodeName, 50);

    if (!this.taskInitialized) {
      // First poll: seed the seen set, don't emit logs
      for (const task of tasks) {
        this.seenTaskUpids.add(task.upid);
      }
      this.taskInitialized = true;
      logger.info('POLLER', `Task tracking initialized with ${tasks.length} existing tasks`);
      return [];
    }

    const newLogs: LogEntry[] = [];

    for (const task of tasks) {
      if (this.seenTaskUpids.has(task.upid)) continue;
      this.seenTaskUpids.add(task.upid);

      const log = this.taskToLogEntry(task, nodeName);
      if (log) {
        newLogs.push(log);
      }
    }

    // Prune old UPIDs to prevent memory leak (keep last 500)
    if (this.seenTaskUpids.size > 500) {
      const arr = Array.from(this.seenTaskUpids);
      this.seenTaskUpids = new Set(arr.slice(arr.length - 500));
    }

    return newLogs;
  }

  private taskToLogEntry(task: ProxmoxTaskItem, nodeName: string): LogEntry | null {
    const vmid = task.id ? parseInt(task.id, 10) : undefined;
    const vmName = vmid ? (this.guestNameCache.get(vmid) || `VM ${vmid}`) : undefined;
    const isOk = !task.status || task.status === 'OK' || task.status === '';
    const isRunning = task.status === undefined || task.status === '';
    const category = this.getTaskCategory(task.type);
    const time = new Date(task.starttime * 1000);
    const timeStr = time.toTimeString().substring(0, 8);

    let message: string;
    let level: 'INFO' | 'WARNING' | 'CRITICAL' = 'INFO';
    let taskStatus: 'ok' | 'running' | 'error' = isRunning ? 'running' : (isOk ? 'ok' : 'error');

    if (!isOk && !isRunning) {
      level = 'WARNING';
    }

    switch (task.type) {
      // QEMU VM operations
      case 'qmstart':
        message = `${timeStr} > ${vmName || 'VM'} started (${task.user})`;
        break;
      case 'qmstop':
      case 'qmshutdown':
        message = `${timeStr} > ${vmName || 'VM'} stopped (${task.user})`;
        break;
      case 'qmcreate':
        message = `${timeStr} > VM ${vmid} created (${task.user})`;
        break;
      case 'qmdestroy':
        message = `${timeStr} > VM ${vmid} destroyed (${task.user})`;
        level = 'WARNING';
        break;
      case 'qmreboot':
        message = `${timeStr} > ${vmName || 'VM'} rebooted (${task.user})`;
        break;
      case 'qmclone':
        message = `${timeStr} > VM ${vmid} cloned (${task.user})`;
        break;
      case 'qmmigrate':
        message = `${timeStr} > ${vmName || 'VM'} migrated (${task.user})`;
        break;
      case 'qmconfig':
        message = `${timeStr} > ${vmName || 'VM'} config changed (${task.user})`;
        break;
      case 'qmsnapshot':
        message = `${timeStr} > ${vmName || 'VM'} snapshot taken (${task.user})`;
        break;
      case 'qmrollback':
        message = `${timeStr} > ${vmName || 'VM'} snapshot rollback (${task.user})`;
        level = 'WARNING';
        break;

      // LXC container operations
      case 'vzstart':
        message = `${timeStr} > ${vmName || 'CT'} started (${task.user})`;
        break;
      case 'vzstop':
      case 'vzshutdown':
        message = `${timeStr} > ${vmName || 'CT'} stopped (${task.user})`;
        break;
      case 'vzcreate':
        message = `${timeStr} > CT ${vmid} created (${task.user})`;
        break;
      case 'vzdestroy':
        message = `${timeStr} > CT ${vmid} destroyed (${task.user})`;
        level = 'WARNING';
        break;
      case 'vzreboot':
        message = `${timeStr} > ${vmName || 'CT'} rebooted (${task.user})`;
        break;
      case 'vzmigrate':
        message = `${timeStr} > ${vmName || 'CT'} migrated (${task.user})`;
        break;

      // Backup
      case 'vzdump':
        message = `${timeStr} > Backup ${vmName || (vmid ? `VM ${vmid}` : 'all')}: ${isOk ? 'completed' : (isRunning ? 'in progress' : 'failed')}`;
        if (!isOk && !isRunning) level = 'CRITICAL';
        break;

      // System updates
      case 'aptupdate':
        message = `${timeStr} > Package list updated (${task.user})`;
        break;
      case 'apt':
        message = `${timeStr} > Package upgrade ${isOk ? 'completed' : (isRunning ? 'in progress' : 'failed')} (${task.user})`;
        break;

      // Storage
      case 'imgcopy':
      case 'download':
        message = `${timeStr} > Image download ${isOk ? 'completed' : (isRunning ? 'in progress' : 'failed')}`;
        break;

      // HA
      case 'hamigrate':
      case 'hastart':
      case 'hastop':
        message = `${timeStr} > HA ${task.type.replace('ha', '')} ${vmName || ''} (${task.user})`;
        break;

      // Service operations
      case 'srvstart':
      case 'srvstop':
      case 'srvrestart':
        message = `${timeStr} > Service ${task.type.replace('srv', '')} (${task.user})`;
        break;

      // Firewall
      case 'fwupdate':
        message = `${timeStr} > Firewall rules updated (${task.user})`;
        break;

      // Cluster
      case 'clusterjoin':
      case 'clustercreate':
        message = `${timeStr} > Cluster ${task.type.replace('cluster', '')} (${task.user})`;
        break;

      default:
        // Generic task log for any other type
        message = `${timeStr} > Task ${task.type}${vmName ? ` (${vmName})` : ''}: ${isOk ? 'OK' : (isRunning ? 'running' : task.status)} (${task.user})`;
        break;
    }

    return {
      id: this.genId(),
      message,
      timestamp: task.starttime * 1000,
      category,
      level,
      taskStatus,
    };
  }

  private getTaskCategory(type: string): LogCategory {
    if (['qmstart', 'qmstop', 'qmshutdown', 'qmcreate', 'qmdestroy', 'qmreboot', 'qmclone', 'qmmigrate', 'qmconfig', 'qmsnapshot', 'qmrollback',
         'vzstart', 'vzstop', 'vzshutdown', 'vzcreate', 'vzdestroy', 'vzreboot', 'vzmigrate'].includes(type)) {
      return 'vm';
    }
    if (type === 'vzdump') return 'backup';
    if (['aptupdate', 'apt'].includes(type)) return 'update';
    if (['imgcopy', 'download'].includes(type)) return 'storage';
    if (['hamigrate', 'hastart', 'hastop'].includes(type)) return 'ha';
    return 'task';
  }
}
