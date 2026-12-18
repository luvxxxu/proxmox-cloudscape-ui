"use client";

export interface FirewallRule {
  pos: number;
  type?: string;
  action?: string;
  macro?: string;
  proto?: string;
  source?: string;
  dest?: string;
  dport?: string;
  sport?: string;
  iface?: string;
  log?: string;
  comment?: string;
  enable?: number | boolean;
}

export interface FirewallOptions {
  enable?: number | boolean;
  policy_in?: string;
  policy_out?: string;
  log_ratelimit?: string;
  ebtables?: number | boolean;
}

export interface FirewallIpSet {
  name: string;
  comment?: string;
  digest?: string;
}

export interface FirewallIpSetEntry {
  cidr: string;
  nomatch?: number | boolean;
  comment?: string;
}

export interface FirewallGroup {
  group: string;
  comment?: string;
  digest?: string;
}

export interface FirewallAlias {
  name: string;
  cidr: string;
  comment?: string;
  digest?: string;
}

const BASE = "/api/proxmox/cluster/firewall";

export const FIREWALL_PATHS = {
  rules: `${BASE}/rules`,
  options: `${BASE}/options`,
  ipSets: `${BASE}/ipset`,
  ipSet: (name: string) => `${BASE}/ipset/${encodeURIComponent(name)}`,
  // The prefix length stays a path separator ("10.0.0.0/24"), as the Proxmox VE web interface sends it.
  ipSetEntry: (name: string, cidr: string) => `${BASE}/ipset/${encodeURIComponent(name)}/${cidr.split("/").map(encodeURIComponent).join("/")}`,
  groups: `${BASE}/groups`,
  group: (name: string) => `${BASE}/groups/${encodeURIComponent(name)}`,
  aliases: `${BASE}/aliases`,
  alias: (name: string) => `${BASE}/aliases/${encodeURIComponent(name)}`,
};

/** Firewall object names (security groups, IP sets, aliases) follow the Proxmox VE ID format. */
export const FIREWALL_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9\-_]+$/;

export const MACROS = ["DNS", "DHCPfwd", "HTTP", "HTTPS", "SSH", "SMTP", "Ping", "NFS", "CIFS"];

export const PROTOCOLS: Array<{ label: string; value: string }> = [
  { label: "TCP", value: "tcp" },
  { label: "UDP", value: "udp" },
  { label: "ICMP", value: "icmp" },
  { label: "ICMPv6", value: "icmpv6" },
  { label: "ESP", value: "esp" },
  { label: "GRE", value: "gre" },
];

export function ruleTypeLabel(value: string | undefined, t: (key: string) => string): string {
  switch ((value ?? "").toLowerCase()) {
    case "in": return t("firewall.typeIn");
    case "out": return t("firewall.typeOut");
    case "forward": return t("firewall.rules.typeForward");
    case "group": return t("firewall.rules.typeGroup");
    default: return value || "-";
  }
}

/** Decode a dynamic route segment safely (names are plain IDs, but URLs can still arrive encoded). */
export function decodeSegment(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] ?? "" : value ?? "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
