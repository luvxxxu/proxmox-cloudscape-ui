import type { SelectProps } from "@cloudscape-design/components/select";
import { formatMessage } from "@/app/components/collection-states";
import { formatResourceBytes, isStorageActive } from "@/app/lib/resource-api";
import { requestResource } from "@/app/lib/resource-request";
import type { ContainerConfigValue, PveContainerConfig, PveContainerInterface } from "./types";

export const formatBytes = formatResourceBytes;

export function fetchProxmox<T>(path: string, init?: RequestInit): Promise<T> {
  return requestResource<T>(path, init);
}

type Translate = (key: string) => string;

/** Base path of this container in the Proxmox API proxy. */
export function containerPath(node: string, vmid: number) {
  return `/api/proxmox/nodes/${encodeURIComponent(node)}/lxc/${vmid}`;
}

export function encodeFormBody(params: URLSearchParams) {
  return {
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: params.toString(),
  };
}

export function errorText(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function optionValue(option: SelectProps.Option | null): string {
  return option?.value ?? "";
}

export function isEnabled(value?: ContainerConfigValue | null) {
  return value === 1 || value === true || value === "1";
}

export function configString(value: ContainerConfigValue | null | undefined): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Absolute timestamp in local time, YYYY-MM-DD HH:mm:ss (24-hour). */
export function formatTimestamp(seconds?: number): string {
  if (!seconds) return "-";
  const date = new Date(seconds * 1000);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatUptime(seconds: number, t: Translate): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return formatMessage(t("containerDetail.uptime.days"), { days, hours });
  if (hours > 0) return formatMessage(t("containerDetail.uptime.hours"), { hours, minutes });
  return formatMessage(t("containerDetail.uptime.minutes"), { minutes });
}

/** Container memory and swap are configured in MiB. */
export function formatMiB(value: ContainerConfigValue | null | undefined): string {
  const mib = Number(configString(value));
  return configString(value) && Number.isFinite(mib) ? formatBytes(mib * 1024 * 1024) : "-";
}

/**
 * Parse a Proxmox property string such as "name=eth0,bridge=vmbr0" or
 * "local-lvm:vm-201-disk-0,size=8G". A part without "=" is stored under `defaultKey`.
 */
export function parsePropertyString(entry: string, defaultKey?: string): Record<string, string> {
  return entry.split(",").reduce<Record<string, string>>((values, part) => {
    const separator = part.indexOf("=");
    if (separator < 0) {
      const value = part.trim();
      if (value) values[defaultKey ?? value] = defaultKey ? value : "";
      return values;
    }
    const key = part.slice(0, separator).trim();
    if (key) values[key] = part.slice(separator + 1).trim();
    return values;
  }, {});
}

function numericKeys(config: PveContainerConfig, prefix: string) {
  const pattern = new RegExp(`^${prefix}(\\d+)$`);
  return Object.keys(config)
    .map((key) => ({ key, match: pattern.exec(key) }))
    .filter((entry): entry is { key: string; match: RegExpExecArray } => entry.match !== null && configString(config[entry.key]) !== "")
    .map(({ key, match }) => ({ key, index: Number(match[1]) }))
    .sort((left, right) => left.index - right.index);
}

export interface NetworkInterfaceRow {
  id: string;
  name: string;
  bridge: string;
  hwaddr: string;
  ip: string;
  ip6: string;
  gw: string;
  firewall: boolean;
  rate: string;
  tag: string;
}

export function getNetworkInterfaces(config: PveContainerConfig): NetworkInterfaceRow[] {
  return numericKeys(config, "net").map(({ key }) => {
    const parsed = parsePropertyString(configString(config[key]));
    return {
      id: key,
      name: parsed.name || key,
      bridge: parsed.bridge ?? "",
      hwaddr: parsed.hwaddr ?? "",
      ip: parsed.ip ?? "",
      ip6: parsed.ip6 ?? "",
      gw: parsed.gw ?? "",
      firewall: parsed.firewall === "1",
      rate: parsed.rate ?? "",
      tag: parsed.tag ?? "",
    };
  });
}

export interface MountPointRow {
  id: string;
  kind: "rootfs" | "mp" | "unused";
  index: number;
  volume: string;
  path: string;
  size: string;
  backup: boolean | null;
  options: string;
}

const MOUNT_KEYS = new Set(["volume", "mp", "size", "backup"]);

function mountOptions(parsed: Record<string, string>) {
  return Object.entries(parsed)
    .filter(([key]) => !MOUNT_KEYS.has(key))
    .map(([key, value]) => (value ? `${key}=${value}` : key))
    .join(", ");
}

export function getMountPoints(config: PveContainerConfig): MountPointRow[] {
  const rows: MountPointRow[] = [];
  const rootfs = configString(config.rootfs);
  if (rootfs) {
    const parsed = parsePropertyString(rootfs, "volume");
    rows.push({ id: "rootfs", kind: "rootfs", index: 0, volume: parsed.volume ?? "", path: "/", size: parsed.size ?? "", backup: true, options: mountOptions(parsed) });
  }
  for (const { key, index } of numericKeys(config, "mp")) {
    const parsed = parsePropertyString(configString(config[key]), "volume");
    const bindMount = (parsed.volume ?? "").startsWith("/");
    rows.push({ id: key, kind: "mp", index, volume: parsed.volume ?? "", path: parsed.mp ?? "", size: parsed.size ?? "", backup: bindMount ? false : isEnabled(parsed.backup), options: mountOptions(parsed) });
  }
  for (const { key, index } of numericKeys(config, "unused")) {
    rows.push({ id: key, kind: "unused", index, volume: configString(config[key]), path: "", size: "", backup: null, options: "" });
  }
  return rows;
}

/** Strip the prefix length from "10.0.0.5/24". */
function addressOnly(cidr: string) {
  return cidr.split("/")[0];
}

/**
 * Addresses for the details summary: what the running container reports, or the static
 * addresses from its configuration ("DHCP" when an interface gets its address dynamically).
 */
export function getIpAddresses(config: PveContainerConfig, reported: PveContainerInterface[] | null, dhcpLabel: string): string[] {
  if (reported) {
    const live = reported
      .filter((entry) => entry.name !== "lo")
      .flatMap((entry) => [entry.inet, entry.inet6])
      .filter((value): value is string => !!value && !value.toLowerCase().startsWith("fe80"))
      .map(addressOnly);
    if (live.length) return [...new Set(live)];
  }
  const configured = getNetworkInterfaces(config).flatMap((row) => [row.ip, row.ip6]).filter(Boolean);
  const addresses = configured
    .filter((value) => !["dhcp", "auto", "manual"].includes(value.toLowerCase()))
    .map(addressOnly);
  if (addresses.length) return [...new Set(addresses)];
  return configured.some((value) => ["dhcp", "auto"].includes(value.toLowerCase())) ? [dhcpLabel] : [];
}

export function storageSupportsContent(storage: { storage: string; content?: string; active?: number; enabled?: number; status?: string }, contentType: string): boolean {
  return isStorageActive(storage) && (storage.content ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .includes(contentType);
}

export function splitTags(value: string): string[] {
  return value.split(/[;,\s]+/).map((tag) => tag.trim()).filter(Boolean);
}
