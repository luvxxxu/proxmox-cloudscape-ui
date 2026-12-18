"use client";

import StatusIndicator, { type StatusIndicatorProps } from "@cloudscape-design/components/status-indicator";
import { useTranslation } from "@/app/lib/use-translation";
import { guestHref } from "@/app/cluster/_shared/guests";

export interface HaResource {
  sid: string;
  type?: string;
  state?: string;
  status?: string;
  request_state?: string;
  node?: string;
  max_relocate?: number;
  max_restart?: number;
  group?: string;
  comment?: string;
}

export interface HaGroup {
  group: string;
  nodes?: string;
  restricted?: number | boolean;
  nofailback?: number | boolean;
  comment?: string;
}

export interface HaStatusEntry {
  id?: string;
  type: string;
  sid?: string;
  node?: string;
  state?: string;
  status?: string;
  request_state?: string;
  quorate?: number;
  timestamp?: number;
}

export const HA_PATHS = {
  resources: "/api/proxmox/cluster/ha/resources",
  groups: "/api/proxmox/cluster/ha/groups",
  status: "/api/proxmox/cluster/ha/status/current",
};

/** Merge live manager state (status/current) into the configured resources. */
export function mergeLiveState(resources: HaResource[], live: HaStatusEntry[]): HaResource[] {
  const liveBySid = new Map(live.filter((entry) => entry.type === "service" && entry.sid).map((entry) => [entry.sid as string, entry]));
  return resources
    .map((resource) => {
      const entry = liveBySid.get(resource.sid);
      return { ...resource, status: entry?.state ?? entry?.status, node: entry?.node, request_state: entry?.request_state };
    })
    .sort((a, b) => a.sid.localeCompare(b.sid));
}

/** "vm:100" -> /vms/100, "ct:201" -> /containers/201. */
export function haResourceHref(sid: string): string | null {
  const [kind, vmid] = sid.split(":");
  return vmid ? guestHref(vmid, kind) : null;
}

export function haResourceVmid(sid: string): number | null {
  const vmid = Number(sid.split(":")[1]);
  return Number.isInteger(vmid) ? vmid : null;
}

/** HA manager service states, mapped to one status vocabulary. */
const HA_STATES: Record<string, [StatusIndicatorProps.Type, string]> = {
  started: ["success", "cluster.ha.started"],
  stopped: ["stopped", "cluster.ha.stopped"],
  disabled: ["stopped", "cluster.ha.disabled"],
  ignored: ["stopped", "cluster.ha.ignored"],
  starting: ["in-progress", "cluster.ha.starting"],
  request_stop: ["in-progress", "cluster.ha.stopping"],
  stopping: ["in-progress", "cluster.ha.stopping"],
  migrate: ["in-progress", "cluster.ha.migrating"],
  relocate: ["in-progress", "cluster.ha.relocating"],
  recovery: ["warning", "cluster.ha.recovering"],
  fence: ["error", "cluster.ha.fencing"],
  freeze: ["info", "cluster.ha.frozen"],
  queued: ["pending", "cluster.ha.queued"],
  deleting: ["in-progress", "cluster.ha.deleting"],
  error: ["error", "cluster.ha.error"],
};

export function haStateLabel(state: string | undefined, t: (key: string) => string): string {
  const key = (state ?? "").toLowerCase();
  const match = HA_STATES[key];
  if (match) return t(match[1]);
  return key ? key.charAt(0).toUpperCase() + key.slice(1) : "-";
}

export function HaStateStatus({ state }: { state?: string }) {
  const { t } = useTranslation();
  const key = (state ?? "").toLowerCase();
  if (!key) return <StatusIndicator type="pending">{t("cluster.ha.noStatus")}</StatusIndicator>;
  const match = HA_STATES[key];
  return <StatusIndicator type={match ? match[0] : "info"}>{haStateLabel(key, t)}</StatusIndicator>;
}

/** "pve1:2,pve2" -> "pve1 (2), pve2". */
export function formatGroupNodes(nodes?: string): string {
  if (!nodes) return "-";
  return nodes
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [node, priority] = entry.split(":");
      return priority ? `${node} (${priority})` : node;
    })
    .join(", ");
}
