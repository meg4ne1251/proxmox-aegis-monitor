// server/src/proxmox/types.ts — Proxmox API Raw Response Types

export interface ProxmoxNodeListItem {
  node: string;
  status: string;
  cpu: number;      // 0-1
  maxcpu: number;
  mem: number;       // bytes
  maxmem: number;    // bytes
  uptime: number;    // seconds
}

export interface ProxmoxNodeStatus {
  cpu: number;
  maxcpu: number;
  memory: {
    used: number;
    total: number;
  };
  netin: number;     // cumulative bytes
  netout: number;    // cumulative bytes
  uptime: number;
}

export interface ProxmoxGuestListItem {
  vmid: number;
  name: string;
  status: string;    // "running" | "stopped" | "paused"
  cpu: number;       // 0-1
  maxcpu: number;
  mem: number;       // bytes (used)
  maxmem: number;    // bytes (total)
  uptime: number;    // seconds
  netin: number;     // cumulative bytes
  netout: number;    // cumulative bytes
}

export interface ProxmoxNodesResponse {
  data: ProxmoxNodeListItem[];
}

export interface ProxmoxNodeStatusResponse {
  data: ProxmoxNodeStatus;
}

export interface ProxmoxGuestListResponse {
  data: ProxmoxGuestListItem[];
}

// ============================================================
// Task / Log Types
// ============================================================

export interface ProxmoxTaskItem {
  upid: string;
  node: string;
  pid: number;
  pstart: number;
  starttime: number;
  endtime?: number;
  type: string;       // 'qmstart','qmstop','qmcreate','vzdump','aptupdate' etc.
  id?: string;        // vmid as string
  user: string;
  status?: string;    // 'OK', error message, or absent if running
}

export interface ProxmoxTaskListResponse {
  data: ProxmoxTaskItem[];
}
