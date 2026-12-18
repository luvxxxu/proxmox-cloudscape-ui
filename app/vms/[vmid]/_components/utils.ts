import type { SelectProps } from "@cloudscape-design/components/select";
import { requestResource } from "@/app/lib/resource-request";
import { formatResourceBytes, isStorageActive, readPropertyValue } from "@/app/lib/resource-api";
import { EMPTY_VALUE, formatMessage } from "@/app/components/collection-states";
import type { GuestAgentInterface, StorageSummary, Translate, VmConfig, VmConfigValue } from "./types";
import { taskDescription } from "@/app/lib/task-label";

export const formatBytes = formatResourceBytes;

export function fetchProxmox<T>(path: string, init?: RequestInit): Promise<T> {
  return requestResource<T>(path, init);
}

/** Proxmox expects form-encoded request bodies for mutations. */
export function encodeFormBody(params: URLSearchParams) {
  return {
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: params.toString(),
  };
}

export function guestPath(node: string, vmid: number, suffix = "") {
  return `/api/proxmox/nodes/${encodeURIComponent(node)}/qemu/${vmid}${suffix}`;
}

export function errorText(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function isEnabled(value?: string | number | boolean | null) {
  return value === 1 || value === true || value === "1";
}

export function getConfigStringValue(value: VmConfigValue | null | undefined): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

export function optionValue(option: SelectProps.Option | null): string {
  return option?.value ?? "";
}

export function textOrDash(value?: string | null) {
  return value?.trim() ? value : EMPTY_VALUE;
}

export function decodeUrlValue(value?: string | null) {
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

/** Absolute timestamp in the console-wide format: YYYY-MM-DD HH:mm:ss (24-hour, local time). */
export function formatTimestamp(seconds?: number): string {
  if (!seconds) return EMPTY_VALUE;
  const date = new Date(seconds * 1000);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Duration such as "4 days 1 hour", using the two most significant units. */
export function formatDuration(totalSeconds: number | undefined, t: Translate): string {
  if (!totalSeconds || totalSeconds <= 0) return EMPTY_VALUE;
  const units: [number, string, string][] = [
    [Math.floor(totalSeconds / 86400), "vmDetail.duration.day", "vmDetail.duration.days"],
    [Math.floor((totalSeconds % 86400) / 3600), "vmDetail.duration.hour", "vmDetail.duration.hours"],
    [Math.floor((totalSeconds % 3600) / 60), "vmDetail.duration.minute", "vmDetail.duration.minutes"],
  ];
  const first = units.findIndex(([value]) => value > 0);
  if (first < 0) return t("vmDetail.duration.lessThanMinute");
  return units
    .slice(first, first + 2)
    .filter(([value]) => value > 0)
    .map(([value, one, many]) => formatMessage(t(value === 1 ? one : many), { count: value }))
    .join(" ");
}

export function storageSupportsContent(storage: StorageSummary, contentType: string): boolean {
  return isStorageActive(storage) && (storage.content ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .includes(contentType);
}

const DISK_KEY = /^(ide|sata|scsi|virtio)\d+$/i;

export function isCdrom(value: VmConfigValue | null | undefined) {
  return typeof value === "string" && /(^|,)media=cdrom(,|$)/.test(value);
}

export function isCloudInitDrive(value: VmConfigValue | null | undefined) {
  return typeof value === "string" && /cloudinit/.test(value.split(",")[0] ?? "");
}

export function hasCloudInitDrive(config: VmConfig) {
  return Object.entries(config).some(([key, value]) => DISK_KEY.test(key) && isCloudInitDrive(value));
}

function sortedConfigEntries(config: VmConfig) {
  return Object.entries(config)
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .sort(([left], [right]) => left.localeCompare(right, undefined, { numeric: true })) as [string, VmConfigValue][];
}

/** Disks that can be resized: hard disks only, never CD/DVD or Cloud-Init drives. */
export function getDiskOptions(config: VmConfig): SelectProps.Option[] {
  return sortedConfigEntries(config)
    .filter(([key, value]) => DISK_KEY.test(key) && typeof value === "string" && !isCdrom(value) && !isCloudInitDrive(value))
    .map(([key, value]) => ({
      label: key,
      value: key,
      description: String(value),
    }));
}

/** The first hard disk in the boot order, falling back to the first hard disk in the configuration. */
export function getBootDisk(config: VmConfig): { key: string; size: string; storage: string } | null {
  const disks = getDiskOptions(config).map((option) => option.value as string);
  const order = readPropertyValue(config.boot, "order").split(/[;,]/).map((entry) => entry.trim());
  const key = order.find((entry) => disks.includes(entry)) ?? getConfigStringValue(config.bootdisk) ?? "";
  const resolved = disks.includes(key) ? key : disks[0];
  if (!resolved) return null;
  const value = getConfigStringValue(config[resolved]);
  return {
    key: resolved,
    size: readPropertyValue(value, "size"),
    storage: value.split(",")[0]?.split(":")[0] ?? "",
  };
}

/** Display "256G" as "256 GiB". */
export function formatDiskSize(size: string) {
  const match = size.match(/^(\d+(?:\.\d+)?)([KMGT])?$/i);
  if (!match) return size;
  const unit = (match[2] ?? "").toUpperCase();
  return unit ? `${match[1]} ${unit}iB` : formatBytes(Number(match[1]));
}

export function parseTags(value: VmConfigValue | null | undefined): string[] {
  return getConfigStringValue(value).split(/[;,\s]+/).map((tag) => tag.trim()).filter(Boolean);
}

/** IPv4 and IPv6 addresses reported by the guest agent, without loopback and link-local addresses. */
export function extractIpAddresses(payload: unknown): string[] {
  const result = payload && typeof payload === "object" && "result" in payload ? (payload as { result: unknown }).result : payload;
  if (!Array.isArray(result)) return [];
  const addresses = (result as GuestAgentInterface[])
    .filter((entry) => entry.name !== "lo")
    .flatMap((entry) => entry["ip-addresses"] ?? [])
    .map((entry) => entry["ip-address"] ?? "")
    .filter((address) => address && !/^127\./.test(address) && address !== "::1" && !/^fe80:/i.test(address));
  return [...new Set(addresses)];
}

const OS_TYPES = ["other", "wxp", "w2k", "w2k3", "w2k8", "wvista", "win7", "win8", "win10", "win11", "l24", "l26", "solaris"];

export function osTypeLabel(value: VmConfigValue | null | undefined, t: Translate) {
  const key = getConfigStringValue(value);
  if (!key) return EMPTY_VALUE;
  return OS_TYPES.includes(key) ? t(`vmDetail.osTypes.${key}`) : key;
}

const TASK_TYPES = ["qmstart", "qmstop", "qmshutdown", "qmreboot", "qmreset", "qmsuspend", "qmresume", "qmpause", "qmigrate", "qmclone", "qmcreate", "qmdestroy", "qmconfig", "qmtemplate", "qmsnapshot", "qmdelsnapshot", "qmrollback", "qmmove", "qmresize", "vzdump", "qmrestore", "vncproxy", "termproxy", "hamigrate", "hastart", "hastop"];

export function taskTypeLabel(type: string, t: Translate) {
  return TASK_TYPES.includes(type) ? t(`vmDetail.taskTypes.${type}`) : taskDescription(t, type);
}

export function haStateLabel(state: string | undefined, t: Translate) {
  if (!state) return EMPTY_VALUE;
  const known = ["started", "stopped", "disabled", "ignored", "error", "migrate", "relocate", "fence", "recovery", "freeze"];
  return known.includes(state) ? t(`vmDetail.haStates.${state}`) : state;
}

/** "8 vCPUs (1 socket, 8 cores)" */
export function cpuTopology(vcpus: number, sockets: number, cores: number, t: Translate) {
  const count = (value: number, one: string, many: string) => formatMessage(t(value === 1 ? one : many), { count: value });
  return formatMessage(t("vmDetail.units.topology"), {
    vcpus: count(vcpus, "vmDetail.units.vcpu", "vmDetail.units.vcpus"),
    sockets: count(sockets, "vmDetail.units.socket", "vmDetail.units.sockets"),
    cores: count(cores, "vmDetail.units.core", "vmDetail.units.cores"),
  });
}

export function yesNo(value: boolean, t: Translate) {
  return value ? t("common.yes") : t("common.no");
}

/** Shared chart labels for Cloudscape cartesian charts. */
export function chartI18n(t: Translate) {
  return {
    legendAriaLabel: t("vmDetail.charts.legend"),
    chartAriaRoleDescription: t("vmDetail.charts.lineChart"),
    xAxisAriaRoleDescription: t("vmDetail.charts.xAxis"),
    yAxisAriaRoleDescription: t("vmDetail.charts.yAxis"),
    detailPopoverDismissAriaLabel: t("common.close"),
  };
}
