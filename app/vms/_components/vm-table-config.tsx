"use client";

import { useMemo } from "react";
import Badge from "@cloudscape-design/components/badge";
import SpaceBetween from "@cloudscape-design/components/space-between";
import type { CollectionPreferencesProps } from "@cloudscape-design/components/collection-preferences";
import type { PropertyFilterProps } from "@cloudscape-design/components/property-filter";
import type { TableProps } from "@cloudscape-design/components/table";
import Link from "@/app/components/app-link";
import { EMPTY_VALUE, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { ResourceStatus } from "@/app/components/resource-status";
import { formatResourceBytes } from "@/app/lib/resource-api";

/** A QEMU guest as returned by /cluster/resources?type=vm. */
export interface VmResource {
  vmid: number;
  template?: number;
  name?: string;
  node: string;
  status: string;
  cpu?: number;
  maxcpu?: number;
  mem?: number;
  maxmem?: number;
  disk?: number;
  maxdisk?: number;
  uptime?: number;
  tags?: string;
  pool?: string;
}

/** A table row: the resource plus derived fields used for display, sorting, and filtering. */
export interface VmRow extends VmResource {
  /** Status shown in the table. Templates use "template" because they can't run. */
  state: string;
  tagList: string[];
}

export function toVmRow(resource: VmResource): VmRow {
  return {
    ...resource,
    state: resource.template === 1 ? "template" : resource.status,
    tagList: (resource.tags ?? "").split(/[;,\s]+/).filter(Boolean),
  };
}

export function isRunning(vm: VmResource) {
  return vm.status === "running";
}

export interface VmTablePreferences {
  pageSize: number;
  wrapLines: boolean;
  stripedRows: boolean;
  contentDensity: "comfortable" | "compact";
  contentDisplay: ReadonlyArray<CollectionPreferencesProps.ContentDisplayItem>;
}

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

const COLUMN_IDS = ["name", "vmid", "status", "node", "cpu", "memory", "disk", "uptime", "tags", "vcpus", "maxmem", "pool"] as const;
const HIDDEN_BY_DEFAULT = new Set<string>(["vcpus", "maxmem", "pool"]);

export function defaultPreferences(pageSize: number, density: "comfortable" | "compact", showTags: boolean): VmTablePreferences {
  return {
    pageSize: PAGE_SIZE_OPTIONS.includes(pageSize) ? pageSize : 20,
    wrapLines: false,
    stripedRows: false,
    contentDensity: density,
    contentDisplay: COLUMN_IDS.map((id) => ({ id, visible: !HIDDEN_BY_DEFAULT.has(id) && (id !== "tags" || showTags) })),
  };
}

/** Merge stored preferences over the defaults. Unknown columns are dropped and new columns are appended. */
export function parsePreferences(raw: string | null, defaults: VmTablePreferences): VmTablePreferences {
  let stored: Partial<VmTablePreferences> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) stored = parsed as Partial<VmTablePreferences>;
  } catch {
    stored = {};
  }
  const known = new Set<string>(COLUMN_IDS);
  const storedColumns = Array.isArray(stored.contentDisplay)
    ? stored.contentDisplay.filter((item): item is CollectionPreferencesProps.ContentDisplayItem => !!item && typeof item.id === "string" && known.has(item.id) && typeof item.visible === "boolean")
    : [];
  const seen = new Set(storedColumns.map((item) => item.id));
  return {
    pageSize: typeof stored.pageSize === "number" && PAGE_SIZE_OPTIONS.includes(stored.pageSize) ? stored.pageSize : defaults.pageSize,
    wrapLines: typeof stored.wrapLines === "boolean" ? stored.wrapLines : defaults.wrapLines,
    stripedRows: typeof stored.stripedRows === "boolean" ? stored.stripedRows : defaults.stripedRows,
    contentDensity: stored.contentDensity === "compact" || stored.contentDensity === "comfortable" ? stored.contentDensity : defaults.contentDensity,
    contentDisplay: [
      ...storedColumns.map((item) => ({ id: item.id, visible: item.visible || item.id === "name" })),
      ...defaults.contentDisplay.filter((item) => !seen.has(item.id)),
    ],
  };
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

export function useVmTableConfig(t: (key: string) => string) {
  return useMemo(() => {
    const statusLabel = (state: string) => {
      if (state === "template") return t("vms.list.templateStatus");
      const key = `status.${state === "prelaunch" ? "starting" : state}`;
      const label = t(key);
      return label === key ? state : label;
    };
    const formatUptime = (seconds: number) => {
      const days = Math.floor(seconds / 86400);
      const hours = Math.floor((seconds % 86400) / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      if (days > 0) return formatMessage(t("vms.list.uptimeDays"), { days, hours });
      if (hours > 0) return formatMessage(t("vms.list.uptimeHours"), { hours, minutes });
      return formatMessage(t("vms.list.uptimeMinutes"), { minutes });
    };

    const columnDefinitions: TableProps.ColumnDefinition<VmRow>[] = [
      {
        id: "name",
        header: t("vms.list.columns.name"),
        cell: (item) => <Link href={`/vms/${item.vmid}`}>{item.name || EMPTY_VALUE}</Link>,
        sortingField: "name",
        isRowHeader: true,
        minWidth: 200,
      },
      { id: "vmid", header: t("vms.list.columns.vmid"), cell: (item) => item.vmid, sortingField: "vmid", minWidth: 100 },
      {
        id: "status",
        header: t("vms.list.columns.status"),
        cell: (item) => <ResourceStatus kind="guest" status={item.state} label={item.state === "template" ? t("vms.list.templateStatus") : undefined} />,
        sortingField: "state",
        minWidth: 140,
      },
      { id: "node", header: t("vms.list.columns.node"), cell: (item) => item.node, sortingField: "node", minWidth: 110 },
      {
        id: "cpu",
        header: t("vms.list.columns.cpu"),
        cell: (item) => (isRunning(item) ? formatPercent(item.cpu ?? 0) : EMPTY_VALUE),
        sortingComparator: (a, b) => (isRunning(a) ? a.cpu ?? 0 : -1) - (isRunning(b) ? b.cpu ?? 0 : -1),
        minWidth: 140,
      },
      {
        id: "memory",
        header: t("vms.list.columns.memory"),
        cell: (item) => (isRunning(item) ? `${formatResourceBytes(item.mem ?? 0)} / ${formatResourceBytes(item.maxmem ?? 0)}` : EMPTY_VALUE),
        sortingComparator: (a, b) => (isRunning(a) ? a.mem ?? 0 : -1) - (isRunning(b) ? b.mem ?? 0 : -1),
        minWidth: 180,
      },
      {
        id: "disk",
        header: t("vms.list.columns.disk"),
        cell: (item) => (item.maxdisk ? formatResourceBytes(item.maxdisk) : EMPTY_VALUE),
        sortingComparator: (a, b) => (a.maxdisk ?? 0) - (b.maxdisk ?? 0),
        minWidth: 130,
      },
      {
        id: "uptime",
        header: t("vms.list.columns.uptime"),
        cell: (item) => (isRunning(item) && item.uptime ? formatUptime(item.uptime) : EMPTY_VALUE),
        sortingComparator: (a, b) => (isRunning(a) ? a.uptime ?? 0 : -1) - (isRunning(b) ? b.uptime ?? 0 : -1),
        minWidth: 110,
      },
      {
        id: "tags",
        header: t("vms.list.columns.tags"),
        cell: (item) => item.tagList.length ? (
          <SpaceBetween direction="horizontal" size="xxs">
            {item.tagList.map((tag) => <Badge key={tag}>{tag}</Badge>)}
          </SpaceBetween>
        ) : EMPTY_VALUE,
        sortingField: "tags",
        minWidth: 140,
      },
      { id: "vcpus", header: t("vms.list.columns.vcpus"), cell: (item) => valueOrDash(item.maxcpu), sortingField: "maxcpu", minWidth: 90 },
      {
        id: "maxmem",
        header: t("vms.list.columns.maxmem"),
        cell: (item) => (item.maxmem ? formatResourceBytes(item.maxmem) : EMPTY_VALUE),
        sortingComparator: (a, b) => (a.maxmem ?? 0) - (b.maxmem ?? 0),
        minWidth: 120,
      },
      { id: "pool", header: t("vms.list.columns.pool"), cell: (item) => valueOrDash(item.pool), sortingField: "pool", minWidth: 120 },
    ];

    const contentDisplayOptions: CollectionPreferencesProps.ContentDisplayOption[] = columnDefinitions.map((column) => ({
      id: column.id!,
      label: column.header as string,
      alwaysVisible: column.id === "name",
    }));

    const enumOperators: PropertyFilterProps.FilteringProperty["operators"] = [
      { operator: "=", tokenType: "enum" },
      { operator: "!=", tokenType: "enum" },
    ];
    const filteringProperties: PropertyFilterProps.FilteringProperty[] = [
      { key: "name", propertyLabel: t("vms.list.columns.name"), groupValuesLabel: t("vms.list.filter.nameValues"), operators: [":", "!:", "=", "!="] },
      { key: "vmid", propertyLabel: t("vms.list.columns.vmid"), groupValuesLabel: t("vms.list.filter.vmidValues"), operators: ["=", "!=", ">", "<", ">=", "<="] },
      { key: "state", propertyLabel: t("vms.list.columns.status"), groupValuesLabel: t("vms.list.filter.statusValues"), operators: enumOperators },
      { key: "node", propertyLabel: t("vms.list.columns.node"), groupValuesLabel: t("vms.list.filter.nodeValues"), operators: enumOperators },
      { key: "tags", propertyLabel: t("vms.list.columns.tags"), groupValuesLabel: t("vms.list.filter.tagValues"), operators: [":", "!:"] },
      { key: "pool", propertyLabel: t("vms.list.columns.pool"), groupValuesLabel: t("vms.list.filter.poolValues"), operators: enumOperators },
    ];

    return { columnDefinitions, contentDisplayOptions, filteringProperties, statusLabel };
  }, [t]);
}
