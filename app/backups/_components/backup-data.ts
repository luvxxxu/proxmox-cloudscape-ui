import { requestResource } from "@/app/lib/resource-request";
import { collectResourceResults, inferBackupGuestType, isStorageActive } from "@/app/lib/resource-api";

interface PveNode {
  node: string;
  status: "online" | "offline" | "unknown";
}

export interface ClusterResource {
  vmid?: number;
  node?: string;
  name?: string;
  status?: string;
  type?: "qemu" | "lxc" | string;
  template?: number;
}

export interface PveStorage {
  storage: string;
  node: string;
  content?: string;
  active?: number;
  enabled?: number;
  shared?: number;
  status?: string;
}

interface PveBackupContent {
  volid: string;
  vmid?: number;
  ctime?: number;
  size?: number;
  format?: string;
  notes?: string;
  content?: string;
  protected?: number;
}

export type GuestType = "qemu" | "lxc" | "unknown";

export interface BackupRow {
  /** De-duplication key: the volume ID for shared storage, node and volume ID for local storage. */
  id: string;
  volid: string;
  /** File name without the storage prefix. */
  name: string;
  vmid: number;
  /** Node used for requests about this backup (the first node that lists it). */
  node: string;
  /** Every node that lists this backup. Several nodes only for shared storage. */
  nodes: string[];
  storage: string;
  shared: boolean;
  size?: number;
  ctime?: number;
  format: string;
  notes?: string;
  protected: boolean;
  guestType: GuestType;
}

export function hasStorageContent(storage: Pick<PveStorage, "content">, type: string) {
  return (storage.content ?? "").split(",").map((value) => value.trim()).filter(Boolean).includes(type);
}

function inferBackupFormat(volid: string, format?: string) {
  if (format) return format;
  const parts = volid.split(".");
  return parts.length > 1 ? parts[parts.length - 1] : "-";
}

function backupName(volid: string) {
  const path = volid.includes(":") ? volid.slice(volid.indexOf(":") + 1) : volid;
  return path.startsWith("backup/") ? path.slice("backup/".length) : path;
}

/**
 * Merge the per-node backup listings. A backup on shared storage is listed once by every node that
 * can reach the storage; it is one file, so it becomes one row. A backup on local (non-shared)
 * storage is a separate file on each node even when the volume ID is the same, so it stays per node.
 */
export function mergeBackups(listings: { node: string; storage: string; shared: boolean; entries: PveBackupContent[] }[]): BackupRow[] {
  const rows = new Map<string, BackupRow>();
  for (const { node, storage, shared, entries } of listings) {
    for (const entry of entries) {
      if (!(entry.content === "backup" || inferBackupGuestType(entry.volid) !== "unknown")) continue;
      const id = shared ? `shared:${entry.volid}` : `${node}:${entry.volid}`;
      const existing = rows.get(id);
      if (existing) {
        if (!existing.nodes.includes(node)) existing.nodes = [...existing.nodes, node].sort();
        existing.node = existing.nodes[0];
        continue;
      }
      rows.set(id, {
        id,
        volid: entry.volid,
        name: backupName(entry.volid),
        vmid: entry.vmid ?? 0,
        node,
        nodes: [node],
        storage,
        shared,
        size: entry.size,
        ctime: entry.ctime,
        format: inferBackupFormat(entry.volid, entry.format),
        notes: entry.notes,
        protected: entry.protected === 1,
        guestType: inferBackupGuestType(entry.volid),
      });
    }
  }
  return [...rows.values()].sort((a, b) => (b.ctime ?? 0) - (a.ctime ?? 0));
}

export async function loadBackups(): Promise<{ backups: BackupRow[]; resources: ClusterResource[]; storages: PveStorage[]; errors: string[] }> {
  const nodes = await requestResource<PveNode[]>("/api/proxmox/nodes");
  const onlineNodes = (nodes ?? []).filter((node) => node.status === "online");

  const [clusterResources, nodeStorages] = await Promise.all([
    requestResource<ClusterResource[]>("/api/proxmox/cluster/resources?type=vm"),
    Promise.allSettled(
      onlineNodes.map(async ({ node }) => {
        const entries = await requestResource<Omit<PveStorage, "node">[]>(`/api/proxmox/nodes/${node}/storage`);
        return (entries ?? []).map((entry) => ({ ...entry, node }));
      }),
    ),
  ]);

  const storageResult = collectResourceResults(nodeStorages, onlineNodes.map((node) => node.node));
  const storages = storageResult.values;
  const backupStorages = storages.filter((storage) => isStorageActive(storage) && hasStorageContent(storage, "backup"));

  const backupLists = await Promise.allSettled(
    backupStorages.map(async ({ node, storage, shared }) => {
      const entries = await requestResource<PveBackupContent[]>(`/api/proxmox/nodes/${node}/storage/${storage}/content?content=backup`);
      return [{ node, storage, shared: shared === 1, entries: entries ?? [] }];
    }),
  );
  const backupResult = collectResourceResults(backupLists, backupStorages.map((storage) => `${storage.node}/${storage.storage}`));

  return {
    backups: mergeBackups(backupResult.values),
    resources: (clusterResources ?? [])
      .filter((resource) => resource.vmid !== undefined && resource.node && resource.type && resource.template !== 1)
      .sort((a, b) => (a.vmid ?? 0) - (b.vmid ?? 0)),
    storages,
    errors: [...storageResult.errors, ...backupResult.errors],
  };
}
