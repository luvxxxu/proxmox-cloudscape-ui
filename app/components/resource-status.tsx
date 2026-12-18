"use client";

import StatusIndicator, { type StatusIndicatorProps } from "@cloudscape-design/components/status-indicator";
import { useTranslation } from "@/app/lib/use-translation";

/**
 * One status vocabulary for the whole console. Every status shown in tables, key-value pairs, and
 * headers goes through these helpers so the same state always has the same icon, color, and label.
 */
type Kind = "guest" | "node" | "storage" | "task" | "service" | "generic";

const GUEST: Record<string, [StatusIndicatorProps.Type, string]> = {
  running: ["success", "status.running"],
  stopped: ["stopped", "status.stopped"],
  paused: ["warning", "status.paused"],
  suspended: ["warning", "status.suspended"],
  prelaunch: ["pending", "status.starting"],
  migrating: ["in-progress", "status.migrating"],
  locked: ["pending", "status.locked"],
};
const NODE: Record<string, [StatusIndicatorProps.Type, string]> = {
  online: ["success", "status.online"],
  offline: ["error", "status.offline"],
};
const STORAGE: Record<string, [StatusIndicatorProps.Type, string]> = {
  available: ["success", "status.available"],
  active: ["success", "status.available"],
  inactive: ["stopped", "status.inactive"],
  disabled: ["stopped", "status.disabled"],
  unavailable: ["error", "status.unavailable"],
  partial: ["warning", "status.partial"],
};
const SERVICE: Record<string, [StatusIndicatorProps.Type, string]> = {
  running: ["success", "status.running"],
  active: ["success", "status.running"],
  stopped: ["stopped", "status.stopped"],
  inactive: ["stopped", "status.stopped"],
  dead: ["stopped", "status.stopped"],
  failed: ["error", "status.failed"],
};

export function resourceStatus(kind: Kind, value: string | null | undefined): { type: StatusIndicatorProps.Type; labelKey: string | null } {
  const key = (value ?? "").toLowerCase();
  if (kind === "task") {
    if (!key || key === "running") return { type: "in-progress", labelKey: "status.running" };
    if (key === "ok") return { type: "success", labelKey: "status.succeeded" };
    if (key.startsWith("warnings")) return { type: "warning", labelKey: "status.warnings" };
    return { type: "error", labelKey: "status.failed" };
  }
  const table = kind === "guest" ? GUEST : kind === "node" ? NODE : kind === "storage" ? STORAGE : kind === "service" ? SERVICE : { ...GUEST, ...NODE, ...STORAGE };
  const match = table[key];
  if (match) return { type: match[0], labelKey: match[1] };
  return { type: key ? "info" : "warning", labelKey: key ? null : "status.unknown" };
}

/** Capitalize an unmapped status value for display ("unknown-state" -> "Unknown-state"). */
function fallbackLabel(value: string) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

export function ResourceStatus({ kind, status, label }: { kind: Kind; status: string | null | undefined; label?: string }) {
  const { t } = useTranslation();
  const { type, labelKey } = resourceStatus(kind, status);
  return <StatusIndicator type={type}>{label ?? (labelKey ? t(labelKey) : fallbackLabel(status ?? ""))}</StatusIndicator>;
}
