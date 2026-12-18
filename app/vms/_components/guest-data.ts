"use client";

import type { SelectProps } from "@cloudscape-design/components/select";
import { requestResource } from "@/app/lib/resource-request";
import { isStorageActive } from "@/app/lib/resource-api";

interface NodeSummary {
  node: string;
  status: string;
}

interface StorageSummary {
  storage: string;
  content?: string;
  active?: number;
  enabled?: number;
}

function byLabel(left: SelectProps.Option, right: SelectProps.Option) {
  return String(left.label).localeCompare(String(right.label));
}

/** Online cluster nodes as select options, sorted by name. */
export async function loadOnlineNodeOptions(exclude?: string): Promise<SelectProps.Option[]> {
  const nodes = await requestResource<NodeSummary[]>("/api/proxmox/nodes");
  return (nodes ?? [])
    .filter((node) => node.status === "online" && node.node !== exclude)
    .map((node) => ({ label: node.node, value: node.node }))
    .sort(byLabel);
}

/** Active storages on a node that can hold VM disk images. */
export async function loadImageStorageOptions(node: string): Promise<SelectProps.Option[]> {
  const storages = await requestResource<StorageSummary[]>(`/api/proxmox/nodes/${encodeURIComponent(node)}/storage`);
  return (storages ?? [])
    .filter((storage) => isStorageActive(storage) && (storage.content ?? "").split(",").map((entry) => entry.trim()).includes("images"))
    .map((storage) => ({ label: storage.storage, value: storage.storage }))
    .sort(byLabel);
}

/** The next free VMID in the cluster. */
export async function loadNextVmid(): Promise<string> {
  const nextId = await requestResource<number | string | { vmid?: number | string }>("/api/proxmox/cluster/nextid");
  const value = typeof nextId === "object" && nextId !== null ? nextId.vmid : nextId;
  return value ? String(value) : "";
}

export function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
