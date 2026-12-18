"use client";

import { useCallback, useEffect, useState } from "react";
import { apiGet } from "./api";

export interface GuestSummary {
  vmid: number;
  name?: string;
  node?: string;
  type?: string;
  template?: number;
}

export interface NodeSummary {
  node: string;
  status?: string;
}

/** Details route of a VM ("qemu" / "vm") or container ("lxc" / "ct"). */
export function guestHref(vmid: number | string, type?: string): string | null {
  const kind = (type ?? "").toLowerCase();
  if (kind === "qemu" || kind === "vm") return `/vms/${vmid}`;
  if (kind === "lxc" || kind === "ct") return `/containers/${vmid}`;
  return null;
}

/** Loads guests and nodes for form selects, once `enabled` turns on. */
export function useGuestsAndNodes(enabled: boolean) {
  const [guests, setGuests] = useState<GuestSummary[]>([]);
  const [nodes, setNodes] = useState<NodeSummary[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "loaded" | "error">("idle");

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const [nextGuests, nextNodes] = await Promise.all([
        apiGet<GuestSummary[]>("/api/proxmox/cluster/resources?type=vm"),
        apiGet<NodeSummary[]>("/api/proxmox/nodes"),
      ]);
      setGuests((nextGuests ?? []).filter((guest) => !guest.template).sort((a, b) => a.vmid - b.vmid));
      setNodes((nextNodes ?? []).slice().sort((a, b) => a.node.localeCompare(b.node)));
      setStatus("loaded");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    if (enabled && status === "idle") void load();
  }, [enabled, load, status]);

  return { guests, nodes, loading: status === "loading", failed: status === "error" };
}
