import type { DateFormat } from "@/app/components/settings-context";
import type { Language } from "@/app/lib/translations";
import type { RrdTimeframe } from "@/app/lib/dashboard-data";

const BYTE_UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];

/** Binary byte size, for example "38.5 GiB". */
export function formatBytes(bytes: number | undefined): string {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return "0 B";
  const exponent = Math.max(0, Math.min(BYTE_UNITS.length - 1, Math.floor(Math.log(value) / Math.log(1024))));
  const scaled = value / 1024 ** exponent;
  return `${scaled >= 100 || exponent === 0 ? scaled.toFixed(0) : scaled.toFixed(1)} ${BYTE_UNITS[exponent]}`;
}

/** Throughput in bytes per second, for example "12.4 MiB/s". */
export function formatRate(bytesPerSecond: number): string {
  return `${formatBytes(bytesPerSecond)}/s`;
}

/** Whole percentage between 0 and 100. */
export function percent(used: number | undefined, total: number | undefined): number {
  const u = Number(used);
  const max = Number(total);
  if (!Number.isFinite(u) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((u / max) * 100)));
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Chart axis label for a time value. Short ranges show the time; longer ranges show the date (24-hour, ISO order). */
export function formatChartTime(date: Date, timeframe: RrdTimeframe): string {
  if (timeframe === "hour" || timeframe === "day") return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (timeframe === "year") return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Absolute timestamp: YYYY-MM-DD HH:mm:ss (24-hour). */
export function formatAbsolute(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Timestamp in the format chosen in preferences. `now` is passed in so rendering stays pure. */
export function formatTimestamp(epochSeconds: number | undefined, now: number, format: DateFormat, language: Language): string {
  if (!epochSeconds || !Number.isFinite(epochSeconds)) return "-";
  const date = new Date(epochSeconds * 1000);
  if (format === "iso") return date.toISOString().replace(/\.\d{3}Z$/, "Z");
  if (format === "absolute") return formatAbsolute(date);
  const seconds = Math.round((date.getTime() - now) / 1000);
  const formatter = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
  const abs = Math.abs(seconds);
  if (abs < 60) return formatter.format(seconds, "second");
  if (abs < 3600) return formatter.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return formatter.format(Math.round(seconds / 3600), "hour");
  return formatter.format(Math.round(seconds / 86400), "day");
}
