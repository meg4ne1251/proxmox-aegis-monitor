// server/src/proxmox/poller.ts
import { Config } from '../config';
import { ProxmoxClient, AuthError } from './client';
import { logger } from '../utils/logger';
import type { HostMetrics, GuestMetrics, MetricsUpdate, ConnectionStatus } from '@shared/types';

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

  // Network rate tracking
  private hostNetPrev: NetworkPrevious | null = null;
  private guestNetPrev: Map<string, NetworkPrevious> = new Map();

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
}
