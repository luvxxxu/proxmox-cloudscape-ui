export interface PveNodeStatus {
  node?: string;
  status?: string;
  cpu?: number;
  wait?: number;
  cpuinfo?: { cpus?: number; cores?: number; model?: string; sockets?: number };
  memory?: { total?: number; used?: number; free?: number };
  rootfs?: { total?: number; used?: number; free?: number; avail?: number };
  swap?: { total?: number; used?: number; free?: number };
  uptime?: number;
  loadavg?: Array<number | string> | string;
  kversion?: string;
  pveversion?: string;
  "current-kernel"?: { sysname?: string; release?: string; machine?: string; version?: string };
  "boot-info"?: { mode?: string; secureboot?: number | boolean };
  [key: string]: unknown;
}

export interface PveNetwork {
  iface: string;
  type: string;
  active?: number;
  autostart?: number;
  method?: string;
  method6?: string;
  address?: string;
  cidr?: string;
  cidr6?: string;
  gateway?: string;
  comments?: string;
}

export interface PveStorage {
  storage: string;
  type: string;
  content: string;
  status?: string;
  active?: number;
  enabled?: number;
  shared?: number;
  total?: number;
  used?: number;
  avail?: number;
}

export interface PveTask {
  upid: string;
  type: string;
  id?: string;
  user: string;
  status?: string;
  starttime: number;
  endtime?: number;
}

export interface PveRrdPoint {
  time: number;
  cpu?: number;
  iowait?: number;
  memused?: number;
  memtotal?: number;
  swapused?: number;
  netin?: number;
  netout?: number;
  loadavg?: number;
}

export interface NodeDetailData {
  status: PveNodeStatus;
  network: PveNetwork[];
  storage: PveStorage[];
  tasks: PveTask[];
}

export interface PveNodeDnsConfig {
  search?: string;
  dns1?: string;
  dns2?: string;
  dns3?: string;
}

export interface PveNodeTimeConfig {
  timezone?: string;
  localtime?: number;
  time?: number;
}

export interface PveNodeSyslogEntry {
  n: number;
  t: string;
}

export interface PveNodeService {
  service: string;
  name?: string;
  desc?: string;
  state?: string;
  "active-state"?: string;
  "unit-state"?: string;
}

export interface PveNodeHostsData {
  data: string;
  digest: string;
}

export interface PveNodePackage {
  Package: string;
  Title?: string;
  OldVersion?: string;
  Version?: string;
  Section?: string;
  Priority?: string;
  Arch?: string;
  Origin?: string;
}

export interface PveNodeCertificate {
  filename: string;
  subject?: string;
  issuer?: string;
  notbefore?: number;
  notafter?: number;
  fingerprint?: string;
  san?: string | string[];
  "public-key-type"?: string;
  "public-key-bits"?: number;
}

export interface PveNodeDisk {
  devpath: string;
  size?: number;
  type?: string;
  vendor?: string;
  model?: string;
  serial?: string;
  wearout?: number | string;
  health?: string;
  gpt?: number | string | boolean;
  used?: string;
}

export interface PveNodeDiskSmartAttribute {
  id?: number | string;
  name?: string;
  value?: number | string;
  worst?: number | string;
  thresh?: number | string;
  threshold?: number | string;
  raw?: number | string;
}

export interface PveNodeDiskSmartData {
  health?: string;
  type?: string;
  text?: string;
  attributes?: PveNodeDiskSmartAttribute[];
}

export interface PveNodeSubscription {
  status?: string;
  message?: string;
  serverid?: string;
  sockets?: number;
  level?: string;
  key?: string;
  next?: string;
  nextduedate?: string;
  productname?: string;
  url?: string;
  regdate?: string;
  checktime?: number;
}

export interface PveNodeFirewallRule {
  pos?: number;
  type?: string;
  action?: string;
  macro?: string;
  proto?: string;
  source?: string;
  dest?: string;
  dport?: string;
  sport?: string;
  comment?: string;
  enable?: number;
}

export interface PveNodeFirewallOptions {
  enable?: number;
  log_level_in?: string;
  log_level_out?: string;
  ndp?: number;
  smurf_log_level?: string;
  tcp_flags_log_level?: string;
}

export interface PveNodeFirewallLogEntry {
  n?: number;
  t?: string;
}

export interface PveNodePciDevice {
  id?: string;
  class?: string;
  vendor?: string;
  device?: string;
  vendor_name?: string;
  device_name?: string;
  subsystem_device?: string;
  subsystem_vendor?: string;
  iommugroup?: number;
  mdev?: boolean | number;
}

export interface PveNodeUsbDevice {
  busnum?: number;
  devnum?: number;
  vendid?: string;
  prodid?: string;
  manufacturer?: string;
  product?: string;
  speed?: string;
  serial?: string;
  class?: number;
  level?: number;
  port?: number;
  usbpath?: string;
}
