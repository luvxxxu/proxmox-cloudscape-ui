export interface ClusterVmResource {
  vmid: number;
  node?: string;
  name?: string;
  status?: string;
  type?: string;
}

export interface VmHaStatus {
  managed?: number;
  state?: string;
  group?: string;
}

export interface VmStatus {
  vmid: number;
  name?: string;
  status: string;
  qmpstatus?: string;
  lock?: string;
  cpus?: number;
  cpu?: number;
  mem?: number;
  maxmem?: number;
  disk?: number;
  maxdisk?: number;
  uptime?: number;
  ha?: VmHaStatus;
  template?: number | boolean | string;
}

/** Proxmox VE RRD sample. QEMU guests report mem/maxmem; node-style fields are accepted as a fallback. */
export interface VmRrdPoint {
  time: number;
  cpu?: number;
  mem?: number;
  maxmem?: number;
  memused?: number;
  memtotal?: number;
  netin?: number;
  netout?: number;
  diskread?: number;
  diskwrite?: number;
}

export type RrdTimeframe = "hour" | "day" | "week" | "month" | "year";

export interface VmSnapshot {
  name: string;
  description?: string;
  snaptime?: number;
  vmstate?: boolean | number;
  parent?: string;
}

export interface VmTask {
  upid: string;
  starttime: number;
  endtime?: number;
  type: string;
  status?: string;
  user: string;
}

export type VmConfigValue = string | number | boolean;
export type VmConfig = Record<string, VmConfigValue | null | undefined>;

export interface VmDetailData {
  node: string;
  status: VmStatus;
  rrd: VmRrdPoint[];
  config: VmConfig;
  snapshots: VmSnapshot[];
  tasks: VmTask[];
}

export interface NodeSummary {
  node: string;
  status: string;
}

export interface ClusterNextId {
  vmid?: number | string;
}

export interface StorageSummary {
  storage: string;
  content?: string;
  active?: number;
  enabled?: number;
}

export interface VmFirewallRule {
  pos: number;
  type?: string;
  action?: string;
  proto?: string;
  source?: string;
  dest?: string;
  dport?: string;
  comment?: string;
  enable?: number | boolean;
}

export interface VmFirewallOptions {
  enable?: number | boolean;
  dhcp?: number | boolean;
  macfilter?: number | boolean;
  policy_in?: string;
  policy_out?: string;
}

export interface VmBackupItem {
  storage: string;
  volid: string;
  vmid?: number | string;
  ctime?: number;
  size?: number;
  notes?: string;
}

export interface GuestAgentInterface {
  name?: string;
  "hardware-address"?: string;
  "ip-addresses"?: { "ip-address"?: string; "ip-address-type"?: string; prefix?: number }[];
}

export type Translate = (key: string) => string;
