import { apiFetch } from "@/app/lib/api-client";
import { requestResource } from "@/app/lib/resource-request";
import { collectResourceResults, formatNetworkCidr, resourceErrorMessage } from "@/app/lib/resource-api";

export interface PveNode {
  node: string;
  status: "online" | "offline" | "unknown";
}

export interface PveNetwork {
  iface: string;
  node: string;
  type: string;
  active?: number;
  address?: string;
  netmask?: string;
  cidr?: string;
  gateway?: string;
  address6?: string;
  netmask6?: string;
  cidr6?: string;
  gateway6?: string;
  bridge_ports?: string;
  ovs_ports?: string;
  autostart?: number;
  comments?: string;
  slaves?: string;
  ovs_bonds?: string;
  bond_mode?: string;
  vlan_raw_device?: string;
  vlan_id?: number | string;
  "vlan-raw-device"?: string;
  "vlan-id"?: number | string;
}

export interface NodeNetworkChanges {
  node: string;
  changes: string;
}

export function interfaceTypeLabel(type: string, t: (key: string) => string): string {
  const key = `network.types.${type}`;
  const label = t(key);
  return label === key ? type : label;
}

/** Bridge ports, bond members, or the VLAN's raw device. */
export function interfacePorts(network: PveNetwork): string {
  if (network.type === "bridge" || network.type === "OVSBridge") return network.bridge_ports ?? network.ovs_ports ?? "";
  if (network.type === "bond" || network.type === "OVSBond") return network.slaves ?? network.ovs_bonds ?? "";
  if (network.type === "vlan") return network.vlan_raw_device ?? network["vlan-raw-device"] ?? "";
  return network.bridge_ports ?? network.slaves ?? "";
}

export function vlanTag(network: PveNetwork): string {
  const value = network.vlan_id ?? network["vlan-id"];
  return value === undefined || value === null ? "" : String(value);
}

export function ipv4Cidr(network: PveNetwork): string {
  return formatNetworkCidr(network);
}

export function ipv6Cidr(network: PveNetwork): string {
  return formatNetworkCidr({ address: network.address6, cidr: network.cidr6, netmask: network.netmask6 });
}

/**
 * GET /nodes/{node}/network. Proxmox VE returns the pending configuration as the interface list
 * and the diff of pending changes as the `changes` attribute next to `data`.
 */
async function fetchNodeNetwork(node: string, t: (key: string) => string): Promise<{ interfaces: PveNetwork[]; changes: string }> {
  const response = await apiFetch(`/api/proxmox/nodes/${node}/network`);
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(resourceErrorMessage(payload, t("network.requestFailed").replace("{status}", String(response.status))));
  }
  if (!payload || typeof payload !== "object" || !("data" in payload)) {
    throw new Error(t("network.invalidResponse"));
  }
  const { data, changes } = payload as { data: Omit<PveNetwork, "node">[] | null; changes?: unknown };
  return {
    interfaces: (data ?? []).map((entry) => ({ ...entry, node })),
    changes: typeof changes === "string" ? changes : "",
  };
}

/** Interfaces and pending changes from every online node. One failing node doesn't hide the others. */
export async function loadClusterNetwork(t: (key: string) => string): Promise<{ nodes: PveNode[]; interfaces: PveNetwork[]; pending: NodeNetworkChanges[]; errors: string[] }> {
  const nodes = await requestResource<PveNode[]>("/api/proxmox/nodes");
  const onlineNodes = (nodes ?? []).filter((node) => node.status === "online");
  const results = await Promise.allSettled(onlineNodes.map(({ node }) => fetchNodeNetwork(node, t)));
  const interfaces = collectResourceResults(
    results.map((result) => (result.status === "fulfilled" ? { status: "fulfilled" as const, value: result.value.interfaces } : result)),
    onlineNodes.map((node) => node.node),
  );
  const pending = results.flatMap((result, index) => (
    result.status === "fulfilled" && result.value.changes.trim() ? [{ node: onlineNodes[index].node, changes: result.value.changes }] : []
  ));
  return { nodes: onlineNodes, interfaces: interfaces.values, pending, errors: interfaces.errors };
}
