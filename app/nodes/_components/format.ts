import { EMPTY_VALUE, formatMessage } from "@/app/components/collection-states";
import { formatResourceBytes } from "@/app/lib/resource-api";

type Translate = (key: string) => string;

export { formatResourceBytes as formatBytes };

/** Compact uptime such as "26d 20h", "5h 12m", or "8m". */
export function formatUptime(seconds: number | undefined, t: Translate): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return EMPTY_VALUE;
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return formatMessage(t("nodes.format.uptimeDays"), { days, hours });
  if (hours > 0) return formatMessage(t("nodes.format.uptimeHours"), { hours, minutes });
  return formatMessage(t("nodes.format.uptimeMinutes"), { minutes });
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

/** Absolute timestamp in the console format YYYY-MM-DD HH:mm:ss (24-hour, local time). */
export function formatTimestamp(epochSeconds?: number): string {
  if (!epochSeconds || !Number.isFinite(epochSeconds)) return EMPTY_VALUE;
  const date = new Date(epochSeconds * 1000);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Task duration such as "1m 52s". */
export function formatDuration(seconds: number | undefined, t: Translate): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return EMPTY_VALUE;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  if (minutes >= 60) return formatMessage(t("nodes.format.uptimeHours"), { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
  if (minutes > 0) return formatMessage(t("nodes.format.durationMinutes"), { minutes, seconds: rest });
  return formatMessage(t("nodes.format.durationSeconds"), { seconds: rest });
}

/** Percentage (0-100) from a used/total pair, or undefined when the total is unknown. */
export function usagePercent(used?: number, total?: number): number | undefined {
  if (used === undefined || !total || !Number.isFinite(used) || !Number.isFinite(total)) return undefined;
  return Math.max(0, Math.min(100, (used / total) * 100));
}

/** Format a 0-1 fraction as a percentage with one decimal ("27.0%"). */
export function formatFraction(value?: number): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return EMPTY_VALUE;
  return `${(value * 100).toFixed(1)}%`;
}

/** "71.0 GiB of 128.0 GiB" */
export function formatUsage(used: number | undefined, total: number | undefined, t: Translate): string {
  if (used === undefined && total === undefined) return EMPTY_VALUE;
  return formatMessage(t("nodes.format.usedOfTotal"), { used: formatResourceBytes(used), total: formatResourceBytes(total) });
}

/** Extract the manager version from "pve-manager/9.1.2/9e3a1b2c". */
export function proxmoxVersion(pveversion?: string): string | undefined {
  if (!pveversion) return undefined;
  const match = pveversion.match(/pve-manager\/([^/\s]+)/);
  return match ? match[1] : pveversion;
}

/** Subscription level code from the node list ("c", "b", "s", "p", or empty). */
export function subscriptionLevelLabel(level: string | undefined, t: Translate): string {
  if (level === undefined || level === null) return EMPTY_VALUE;
  const key = { c: "community", b: "basic", s: "standard", p: "premium" }[level.trim().toLowerCase()];
  return t(`nodes.format.subscription.${key ?? "none"}`);
}
