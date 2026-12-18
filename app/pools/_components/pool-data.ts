import { requestResource } from "@/app/lib/resource-request";

export interface PoolMember {
  id: string;
  node?: string;
  type?: "qemu" | "lxc" | "storage" | string;
  name?: string;
  status?: string;
  storage?: string;
  vmid?: number;
}

interface PoolSummary {
  poolid: string;
  comment?: string;
}

interface PoolDetail extends PoolSummary {
  members?: PoolMember[];
}

export interface PoolRecord {
  poolid: string;
  comment: string;
  members: PoolMember[];
}

// Proxmox VE pool ID format (pve-poolid), including up to two levels of nested pools.
export const POOL_ID_PATTERN = /^[A-Za-z0-9.\-_]+(?:\/[A-Za-z0-9.\-_]+){0,2}$/;

export function poolPath(poolid: string) {
  return `/api/proxmox/pools/${encodeURIComponent(poolid)}`;
}

export async function loadPool(poolid: string): Promise<PoolRecord> {
  const detail = await requestResource<PoolDetail>(poolPath(poolid));
  return { poolid, comment: detail.comment ?? "", members: detail.members ?? [] };
}

export async function loadPools(): Promise<PoolRecord[]> {
  const summaries = await requestResource<PoolSummary[]>("/api/proxmox/pools");
  const pools = await Promise.all((summaries ?? []).map(({ poolid }) => loadPool(poolid)));
  return pools.sort((a, b) => a.poolid.localeCompare(b.poolid));
}

export function memberTypeKey(type?: string) {
  if (type === "qemu") return "pools.virtualMachine";
  if (type === "lxc") return "pools.container";
  if (type === "storage") return "pools.storage";
  return "common.other";
}

export function memberKey(member: PoolMember) {
  return `${member.type ?? "unknown"}:${member.id}`;
}

export function memberName(member: PoolMember) {
  return member.type === "storage" ? member.storage ?? member.id : member.id.replace(/^(?:qemu|lxc)\//, "");
}

export function countMembers(pool: PoolRecord) {
  const guests = pool.members.filter((member) => member.type === "qemu" || member.type === "lxc").length;
  const storage = pool.members.filter((member) => member.type === "storage").length;
  return { guests, storage, total: pool.members.length };
}
