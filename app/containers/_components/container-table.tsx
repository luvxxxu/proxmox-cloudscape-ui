"use client";

import Badge from "@cloudscape-design/components/badge";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import SpaceBetween from "@cloudscape-design/components/space-between";
import type { CollectionPreferencesProps } from "@cloudscape-design/components/collection-preferences";
import type { TableProps } from "@cloudscape-design/components/table";
import Link from "@/app/components/app-link";
import { EMPTY_VALUE, formatMessage } from "@/app/components/collection-states";
import { ResourceStatus } from "@/app/components/resource-status";
import { formatResourceBytes } from "@/app/lib/resource-api";

/** A container row from /cluster/resources?type=vm. */
export interface PveContainer {
  vmid: number;
  template?: number;
  name?: string;
  status: string;
  node: string;
  cpu?: number;
  maxcpu?: number;
  mem?: number;
  maxmem?: number;
  disk?: number;
  maxdisk?: number;
  uptime?: number;
  tags?: string;
  pool?: string;
  /** First IPv4 address that the running container reports (filled in separately). */
  ip?: string;
}

export type Translate = (key: string) => string;

export const COLUMN_IDS = ["name", "vmid", "status", "node", "cpu", "memory", "disk", "uptime", "tags", "ip", "pool"] as const;
type ColumnId = (typeof COLUMN_IDS)[number];
// Uptime, tags, and pool are off by default so that the table fits next to the open navigation.
const HIDDEN_BY_DEFAULT: ReadonlySet<ColumnId> = new Set<ColumnId>(["uptime", "tags", "pool"]);
const PAGE_SIZES = [10, 20, 50, 100];

export interface TablePreferences {
  pageSize: number;
  wrapLines: boolean;
  stripedRows: boolean;
  contentDensity: "comfortable" | "compact";
  contentDisplay: ReadonlyArray<CollectionPreferencesProps.ContentDisplayItem>;
}

export function defaultPreferences(pageSize: number, density: "comfortable" | "compact"): TablePreferences {
  return {
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : 20,
    wrapLines: false,
    stripedRows: false,
    contentDensity: density,
    contentDisplay: COLUMN_IDS.map((id) => ({ id, visible: !HIDDEN_BY_DEFAULT.has(id) })),
  };
}

/** Merge stored preferences over the defaults, dropping unknown columns and adding new ones. */
export function parsePreferences(raw: string | null, defaults: TablePreferences): TablePreferences {
  if (!raw) return defaults;
  try {
    const stored = JSON.parse(raw) as Partial<TablePreferences> | null;
    if (!stored || typeof stored !== "object") return defaults;
    const known = new Set<string>(COLUMN_IDS);
    const display = Array.isArray(stored.contentDisplay)
      ? stored.contentDisplay.filter((item): item is CollectionPreferencesProps.ContentDisplayItem =>
        !!item && typeof item === "object" && typeof item.id === "string" && known.has(item.id) && typeof item.visible === "boolean")
        .map((item) => ({ id: item.id, visible: item.visible }))
      : [];
    const seen = new Set(display.map((item) => item.id));
    const contentDisplay = [...display, ...defaults.contentDisplay.filter((item) => !seen.has(item.id))];
    return {
      pageSize: typeof stored.pageSize === "number" && PAGE_SIZES.includes(stored.pageSize) ? stored.pageSize : defaults.pageSize,
      wrapLines: typeof stored.wrapLines === "boolean" ? stored.wrapLines : defaults.wrapLines,
      stripedRows: typeof stored.stripedRows === "boolean" ? stored.stripedRows : defaults.stripedRows,
      contentDensity: stored.contentDensity === "compact" || stored.contentDensity === "comfortable" ? stored.contentDensity : defaults.contentDensity,
      contentDisplay,
    };
  } catch {
    return defaults;
  }
}

export function pageSizeOptions(t: Translate) {
  return PAGE_SIZES.map((value) => ({ value, label: formatMessage(t("containers.list.preferences.pageSizeOption"), { count: value }) }));
}

export function isRunning(container: PveContainer) {
  return container.status === "running";
}

export function isTemplate(container: PveContainer) {
  return container.template === 1;
}

/** Display name: the hostname, or the CT ID when the container has no name. */
export function containerLabel(container: PveContainer) {
  return container.name ? `${container.name} (${container.vmid})` : String(container.vmid);
}

export function parseTags(tags: string | undefined): string[] {
  return (tags ?? "").split(/[;,\s]+/).map((tag) => tag.trim()).filter(Boolean);
}

export function formatPercent(value: number | undefined) {
  return `${((value ?? 0) * 100).toFixed(1)}%`;
}

export function formatUsage(used: number | undefined, total: number | undefined) {
  if (!total) return EMPTY_VALUE;
  return `${formatResourceBytes(used ?? 0)} / ${formatResourceBytes(total)}`;
}

export function formatUptime(t: Translate, seconds: number | undefined) {
  if (!seconds || seconds <= 0) return EMPTY_VALUE;
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return formatMessage(t("containers.list.uptimeDays"), { days, hours });
  if (hours > 0) return formatMessage(t("containers.list.uptimeHours"), { hours, minutes });
  return formatMessage(t("containers.list.uptimeMinutes"), { minutes });
}

/** Text that the filter matches against: every column value as shown, plus the raw status. */
export function filterText(t: Translate, container: PveContainer) {
  return [
    container.name ?? "",
    String(container.vmid),
    container.status,
    t(`status.${container.status}`),
    container.node,
    container.pool ?? "",
    container.ip ?? "",
    ...parseTags(container.tags),
  ].join(" ").toLowerCase();
}

export function columnLabels(t: Translate): Record<ColumnId, string> {
  return {
    name: t("containers.list.columns.name"),
    vmid: t("containers.list.columns.ctid"),
    status: t("containers.list.columns.status"),
    node: t("containers.list.columns.node"),
    cpu: t("containers.list.columns.cpu"),
    memory: t("containers.list.columns.memory"),
    disk: t("containers.list.columns.disk"),
    uptime: t("containers.list.columns.uptime"),
    tags: t("containers.list.columns.tags"),
    ip: t("containers.list.columns.ip"),
    pool: t("containers.list.columns.pool"),
  };
}

export function contentDisplayOptions(t: Translate): CollectionPreferencesProps.ContentDisplayOption[] {
  const labels = columnLabels(t);
  return COLUMN_IDS.map((id) => ({ id, label: labels[id], ...(id === "name" ? { alwaysVisible: true } : {}) }));
}

export function columnDefinitions(t: Translate): TableProps.ColumnDefinition<PveContainer>[] {
  const labels = columnLabels(t);
  return [
    {
      id: "name",
      header: labels.name,
      cell: (item) => (
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          <Link href={`/containers/${item.vmid}`}>{item.name || String(item.vmid)}</Link>
          {isTemplate(item) ? <Badge>{t("containers.list.template")}</Badge> : null}
        </SpaceBetween>
      ),
      sortingComparator: (a, b) => (a.name ?? "").localeCompare(b.name ?? ""),
      isRowHeader: true,
      width: 130,
      minWidth: 120,
    },
    { id: "vmid", header: labels.vmid, cell: (item) => item.vmid, sortingField: "vmid", width: 100, minWidth: 90 },
    { id: "status", header: labels.status, cell: (item) => <ResourceStatus kind="guest" status={item.status} />, sortingField: "status", width: 120, minWidth: 110 },
    { id: "node", header: labels.node, cell: (item) => item.node, sortingField: "node", width: 100, minWidth: 90 },
    {
      id: "cpu",
      header: labels.cpu,
      cell: (item) => (isRunning(item) ? formatPercent(item.cpu) : EMPTY_VALUE),
      sortingComparator: (a, b) => (a.cpu ?? 0) - (b.cpu ?? 0),
      width: 130,
      minWidth: 110,
    },
    {
      id: "memory",
      header: labels.memory,
      cell: (item) => formatUsage(item.mem, item.maxmem),
      sortingComparator: (a, b) => (a.mem ?? 0) - (b.mem ?? 0),
      width: 172,
      minWidth: 140,
    },
    {
      id: "disk",
      header: labels.disk,
      cell: (item) => formatUsage(item.disk, item.maxdisk),
      sortingComparator: (a, b) => (a.disk ?? 0) - (b.disk ?? 0),
      width: 185,
      minWidth: 140,
    },
    {
      id: "uptime",
      header: labels.uptime,
      cell: (item) => (isRunning(item) ? formatUptime(t, item.uptime) : EMPTY_VALUE),
      sortingComparator: (a, b) => (a.uptime ?? 0) - (b.uptime ?? 0),
      width: 110,
      minWidth: 90,
    },
    {
      id: "tags",
      header: labels.tags,
      cell: (item) => {
        const tags = parseTags(item.tags);
        return tags.length ? (
          <SpaceBetween direction="horizontal" size="xxs">
            {tags.map((tag) => <Badge key={tag}>{tag}</Badge>)}
          </SpaceBetween>
        ) : EMPTY_VALUE;
      },
      width: 140,
      minWidth: 100,
    },
    {
      id: "ip",
      header: labels.ip,
      cell: (item) => (item.ip ? (
        <CopyToClipboard
          variant="inline"
          textToCopy={item.ip}
          copyButtonAriaLabel={t("containers.list.aria.copyIp")}
          copySuccessText={t("containers.list.aria.ipCopied")}
          copyErrorText={t("containers.list.aria.ipCopyFailed")}
        />
      ) : EMPTY_VALUE),
      sortingComparator: (a, b) => (a.ip ?? "").localeCompare(b.ip ?? "", undefined, { numeric: true }),
      width: 140,
      minWidth: 120,
    },
    {
      id: "pool",
      header: labels.pool,
      cell: (item) => item.pool || EMPTY_VALUE,
      sortingComparator: (a, b) => (a.pool ?? "").localeCompare(b.pool ?? ""),
      width: 130,
      minWidth: 100,
    },
  ];
}
