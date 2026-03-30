// server/src/proxmox/client.ts
import https from 'https';
import { Config } from '../config';
import { logger } from '../utils/logger';
import {
  ProxmoxNodesResponse,
  ProxmoxNodeStatusResponse,
  ProxmoxGuestListResponse,
  ProxmoxNodeListItem,
  ProxmoxGuestListItem,
  ProxmoxTaskListResponse,
  ProxmoxTaskItem,
} from './types';

// Reusable HTTPS agent for SSL verification bypass
const insecureAgent = new https.Agent({ rejectUnauthorized: false });

export class ProxmoxClient {
  private baseUrl: string;
  private authHeader: string;
  private timeout: number;
  private retryCount: number;
  private verifySsl: boolean;

  constructor(config: Config) {
    this.baseUrl = config.proxmoxHost;
    this.authHeader = `PVEAPIToken=${config.proxmoxTokenId}=${config.proxmoxTokenSecret}`;
    this.timeout = config.proxmoxApiTimeoutMs;
    this.retryCount = config.proxmoxApiRetryCount;
    this.verifySsl = config.proxmoxVerifySsl;
  }

  private async fetchJson<T>(path: string): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const fetchOptions: RequestInit & { agent?: https.Agent } = {
        method: 'GET',
        headers: {
          Authorization: this.authHeader,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
      };

      // Apply SSL bypass agent for self-signed certificates
      if (!this.verifySsl) {
        (fetchOptions as Record<string, unknown>).agent = insecureAgent;
      }

      const response = await fetch(url, fetchOptions);

      if (response.status === 401 || response.status === 403) {
        throw new AuthError(`Authentication failed: ${response.status}`);
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return await response.json() as T;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private async fetchWithRetry<T>(path: string): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.retryCount; attempt++) {
      try {
        return await this.fetchJson<T>(path);
      } catch (error) {
        lastError = error as Error;

        // Don't retry auth errors
        if (error instanceof AuthError) {
          throw error;
        }

        if (attempt < this.retryCount) {
          const baseDelay = 1000 * Math.pow(2, attempt);
          const jitter = baseDelay * 0.2 * (Math.random() * 2 - 1); // ±20%
          const delay = Math.round(baseDelay + jitter);
          logger.warn('PROXMOX', `Request failed (attempt ${attempt + 1}/${this.retryCount + 1}), retrying in ${delay}ms: ${(error as Error).message}`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }

    throw lastError!;
  }

  async getNodes(): Promise<ProxmoxNodeListItem[]> {
    const response = await this.fetchWithRetry<ProxmoxNodesResponse>('/api2/json/nodes');
    return response.data;
  }

  async getNodeStatus(node: string): Promise<ProxmoxNodeStatusResponse['data']> {
    const response = await this.fetchWithRetry<ProxmoxNodeStatusResponse>(`/api2/json/nodes/${node}/status`);
    return response.data;
  }

  async getQemuVMs(node: string): Promise<ProxmoxGuestListItem[]> {
    const response = await this.fetchWithRetry<ProxmoxGuestListResponse>(`/api2/json/nodes/${node}/qemu`);
    return response.data;
  }

  async getLxcContainers(node: string): Promise<ProxmoxGuestListItem[]> {
    const response = await this.fetchWithRetry<ProxmoxGuestListResponse>(`/api2/json/nodes/${node}/lxc`);
    return response.data;
  }

  async getTasks(node: string, limit = 50): Promise<ProxmoxTaskItem[]> {
    const response = await this.fetchWithRetry<ProxmoxTaskListResponse>(
      `/api2/json/nodes/${node}/tasks?limit=${limit}&source=all`
    );
    return response.data;
  }
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}
