import type { PveNode, PveResource } from "@/app/lib/dashboard-data";
import { percent } from "./format";

export interface StorageSummary {
  key: string;
  name: string;
  node: string;
  shared: boolean;
  type?: string;
  used: number;
  total: number;
  usage: number;
}

type StorageResource = PveResource & { storage?: unknown; shared?: unknown; plugintype?: unknown };

/**
 * Storage entries from /cluster/resources, one per storage. Shared storage (Ceph, NFS, and so on) is
 * reported once per node, so it's counted once to keep cluster totals accurate.
 */
export function summarizeStorage(resources: PveResource[]): StorageSummary[] {
  const byKey = new Map<string, StorageSummary>();
  for (const resource of resources as StorageResource[]) {
    if (resource.type !== "storage") continue;
    const total = Number(resource.maxdisk) || 0;
    if (total <= 0) continue;
    const name = typeof resource.storage === "string" ? resource.storage : resource.id.split("/").pop() || resource.id;
    const shared = resource.shared === 1 || resource.shared === true;
    const key = shared ? `shared/${name}` : `${resource.node}/${name}`;
    if (byKey.has(key)) continue;
    const used = Math.max(0, Number(resource.disk) || 0);
    byKey.set(key, {
      key,
      name,
      node: resource.node,
      shared,
      type: typeof resource.plugintype === "string" ? resource.plugintype : undefined,
      used,
      total,
      usage: percent(used, total),
    });
  }
  return [...byKey.values()];
}

export interface GuestSummary {
  key: string;
  vmid?: number;
  name: string;
  kind: "qemu" | "lxc";
  node: string;
  cpu: number;
  memory: number;
}

/** Running, non-template guests with the highest CPU usage. */
export function topGuests(resources: PveResource[], limit: number): GuestSummary[] {
  return resources
    .filter((resource) => (resource.type === "qemu" || resource.type === "lxc") && !resource.template && resource.status === "running")
    .map((resource) => ({
      key: resource.id,
      vmid: resource.vmid,
      name: resource.name || String(resource.vmid ?? resource.id),
      kind: resource.type as "qemu" | "lxc",
      node: resource.node,
      cpu: Math.max(0, Number(resource.cpu) || 0) * 100,
      memory: percent(resource.mem, resource.maxmem),
    }))
    .sort((a, b) => b.cpu - a.cpu || b.memory - a.memory)
    .slice(0, limit);
}

/** Memory utilization of a node as a percentage with one decimal place. */
export function nodeMemoryPercent(node: PveNode): number {
  return node.maxmem > 0 ? Math.round((node.mem / node.maxmem) * 1000) / 10 : 0;
}

/** CPU utilization of a node as a percentage with one decimal place. */
export function nodeCpuPercent(node: PveNode): number {
  return Math.round(node.cpu * 1000) / 10;
}
