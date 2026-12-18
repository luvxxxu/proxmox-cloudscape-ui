"use client";

import { requestResource } from "@/app/lib/resource-request";
import { formatMessage } from "@/app/components/collection-states";

type Translate = (key: string) => string;

/** Proxmox writes use URL-encoded form bodies. */
export function formRequest(method: "POST" | "PUT" | "DELETE", params?: URLSearchParams): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: (params ?? new URLSearchParams()).toString(),
  };
}

export function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  return requestResource<T>(path, signal ? { signal } : undefined);
}

/** Write request. Without params, no body is sent (for example DELETE or schedule_now). */
export function apiSend<T = unknown>(path: string, method: "POST" | "PUT" | "DELETE", params?: URLSearchParams): Promise<T> {
  return requestResource<T>(path, params ? formRequest(method, params) : { method });
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** Proxmox boolean flags arrive as 0/1 numbers, booleans, or strings. */
export function isFlagSet(value: unknown): boolean {
  return value === 1 || value === true || value === "1";
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

/** Absolute timestamp in 24-hour local time: YYYY-MM-DD HH:mm:ss. Epoch seconds in, "-" when missing. */
export function formatTimestamp(epochSeconds?: number | null): string {
  if (epochSeconds === undefined || epochSeconds === null || !Number.isFinite(epochSeconds) || epochSeconds <= 0) return "-";
  const date = new Date(epochSeconds * 1000);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Same format for a Date (used for API date-time parameters). */
export function formatDateTime(date: Date): string {
  return formatTimestamp(date.getTime() / 1000);
}

/** Human-readable duration ("1 h 5 min", "1 min 52 s", "3.4 s"). */
export function formatDuration(seconds: number | undefined | null, t: Translate): string {
  if (seconds === undefined || seconds === null || !Number.isFinite(seconds) || seconds < 0) return "-";
  if (seconds < 60) {
    const value = seconds < 10 && !Number.isInteger(seconds) ? Math.round(seconds * 10) / 10 : Math.round(seconds);
    return formatMessage(t("cluster.time.seconds"), { value });
  }
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const parts: string[] = [];
  if (hours) parts.push(formatMessage(t("cluster.time.hours"), { value: hours }));
  if (minutes || hours) parts.push(formatMessage(t("cluster.time.minutes"), { value: minutes }));
  if (!hours && rest) parts.push(formatMessage(t("cluster.time.seconds"), { value: rest }));
  return parts.join(" ");
}

/** Parse "key=value,key2=value2" Proxmox property strings. */
export function parsePropertyString(value?: string | null): Record<string, string> {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .reduce<Record<string, string>>((result, entry) => {
      const [rawKey, ...rawValue] = entry.split("=");
      const key = rawKey?.trim();
      if (key) result[key] = rawValue.join("=").trim();
      return result;
    }, {});
}
