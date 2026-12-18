export interface PveResource {
  vmid?: number;
  node: string;
  type: string;
  name?: string;
  status: string;
  cpu?: number;
  maxcpu?: number;
  mem?: number;
  maxmem?: number;
  disk?: number;
  maxdisk?: number;
  uptime?: number;
  template?: number;
  hastate?: string;
  tags?: string;
  lock?: string;
}

export type ContainerConfigValue = string | number | boolean;
export type PveContainerConfig = Record<string, ContainerConfigValue | null | undefined>;

export interface PveSnapshot {
  name: string;
  description?: string;
  snaptime?: number;
  vmstate?: number;
  parent?: string;
}

export interface PveTask {
  upid: string;
  node: string;
  type: string;
  id?: string;
  user: string;
  status?: string;
  starttime: number;
  endtime?: number;
}

/** Container RRD samples. Proxmox reports mem/maxmem for guests; memused/memtotal are accepted as fallbacks. */
export interface PveRrdPoint {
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

export interface ContainerDetailData {
  resource: PveResource;
  config: PveContainerConfig;
  snapshots: PveSnapshot[];
  tasks: PveTask[];
  rrd: PveRrdPoint[];
}

/** Addresses reported from inside a running container (GET /nodes/{node}/lxc/{vmid}/interfaces). */
export interface PveContainerInterface {
  name?: string;
  hwaddr?: string;
  inet?: string;
  inet6?: string;
}

/** What every tab needs to address the container through the API. */
export interface ContainerScope {
  node: string;
  vmid: number;
  name: string;
}
