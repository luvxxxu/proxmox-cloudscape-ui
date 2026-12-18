import { requestResource } from "@/app/lib/resource-request";
import { collectResourceResults, isStorageActive } from "@/app/lib/resource-api";

export interface PveNode {
  node: string;
  status: "online" | "offline" | "unknown";
}

/** One storage as seen by one node (GET /nodes/{node}/storage). */
export interface NodeStorage {
  storage: string;
  node: string;
  type: string;
  content: string;
  active?: number;
  enabled?: number;
  shared?: number;
  status?: string;
  total?: number;
  used?: number;
  avail?: number;
  used_fraction?: number;
}

export type StorageState = "available" | "partial" | "unavailable" | "disabled";

/** One storage across the cluster: the per-node entries grouped by storage ID. */
export interface StorageSummary {
  storage: string;
  type: string;
  content: string[];
  shared: boolean;
  enabled: boolean;
  nodes: NodeStorage[];
  activeNodes: number;
  state: StorageState;
  total?: number;
  used?: number;
  avail?: number;
  /** Used fraction from 0 to 1, or undefined when no node reports usage. */
  fraction?: number;
}

export const KNOWN_CONTENT_TYPES = ["images", "rootdir", "vztmpl", "iso", "backup", "snippets", "import"] as const;

export function parseContent(content?: string): string[] {
  return (content ?? "").split(",").map((entry) => entry.trim()).filter(Boolean);
}

export function storageTypeLabel(type: string, t: (key: string) => string): string {
  const key = `storage.types.${type}`;
  const label = t(key);
  return label === key ? type : label;
}

export function contentLabel(content: string, t: (key: string) => string): string {
  const key = `storage.contentLabels.${content}`;
  const label = t(key);
  return label === key ? content : label;
}

export function contentList(content: string[], t: (key: string) => string): string {
  return content.map((entry) => contentLabel(entry, t)).join(", ");
}

/** Usage as a percentage with one decimal, for ProgressBar. */
export function usagePercent(fraction?: number): number {
  if (fraction === undefined || !Number.isFinite(fraction)) return 0;
  return Math.max(0, Math.min(100, Math.round(fraction * 1000) / 10));
}

function nodeFraction(entry: NodeStorage): number | undefined {
  if (entry.used_fraction !== undefined && Number.isFinite(entry.used_fraction)) return entry.used_fraction;
  if (entry.total && entry.used !== undefined) return entry.used / entry.total;
  return undefined;
}

export function nodeUsage(entry: NodeStorage) {
  return { total: entry.total, used: entry.used, avail: entry.avail, fraction: nodeFraction(entry) };
}

/**
 * Group per-node storage entries by storage ID. Shared storage reports the same capacity on every node,
 * so its usage is taken from one active node. Local storage is separate on each node, so its usage is summed.
 */
export function summarizeStorage(entries: NodeStorage[]): StorageSummary[] {
  const groups = new Map<string, NodeStorage[]>();
  for (const entry of entries) {
    const group = groups.get(entry.storage);
    if (group) group.push(entry);
    else groups.set(entry.storage, [entry]);
  }
  return [...groups.entries()].map(([storage, nodes]) => {
    const sorted = [...nodes].sort((a, b) => a.node.localeCompare(b.node));
    const first = sorted[0];
    const shared = sorted.some((entry) => entry.shared === 1);
    const enabled = sorted.some((entry) => entry.enabled !== 0);
    const active = sorted.filter((entry) => isStorageActive(entry));
    const measured = active.filter((entry) => entry.total !== undefined && entry.total > 0);
    let total: number | undefined;
    let used: number | undefined;
    let avail: number | undefined;
    if (measured.length) {
      const sources = shared ? [measured[0]] : measured;
      total = sources.reduce((sum, entry) => sum + (entry.total ?? 0), 0);
      used = sources.reduce((sum, entry) => sum + (entry.used ?? 0), 0);
      avail = sources.reduce((sum, entry) => sum + (entry.avail ?? 0), 0);
    }
    const state: StorageState = !enabled ? "disabled" : active.length === sorted.length ? "available" : active.length === 0 ? "unavailable" : "partial";
    return {
      storage,
      type: first.type,
      content: parseContent(first.content),
      shared,
      enabled,
      nodes: sorted,
      activeNodes: active.length,
      state,
      total,
      used,
      avail,
      fraction: total ? (used ?? 0) / total : undefined,
    };
  });
}

/** Load every storage entry from the online nodes. One failing node doesn't hide the others. */
export async function loadNodeStorage(): Promise<{ nodes: PveNode[]; entries: NodeStorage[]; errors: string[] }> {
  const nodes = await requestResource<PveNode[]>("/api/proxmox/nodes");
  const onlineNodes = (nodes ?? []).filter((node) => node.status === "online");
  const lists = await Promise.allSettled(
    onlineNodes.map(async ({ node }) => {
      const entries = await requestResource<Omit<NodeStorage, "node">[]>(`/api/proxmox/nodes/${node}/storage`);
      return (entries ?? []).map((entry) => ({ ...entry, node }));
    }),
  );
  const result = collectResourceResults(lists, onlineNodes.map((node) => node.node));
  return { nodes: nodes ?? [], entries: result.values, errors: result.errors };
}
