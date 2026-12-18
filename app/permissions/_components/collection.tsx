"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import CollectionPreferences, { type CollectionPreferencesProps } from "@cloudscape-design/components/collection-preferences";
import type { TableProps } from "@cloudscape-design/components/table";
import { formatMessage } from "@/app/components/collection-states";
import { useTranslation } from "@/app/lib/use-translation";

export interface TablePreferences {
  pageSize: number;
  wrapLines: boolean;
  stripedRows: boolean;
  contentDensity: "comfortable" | "compact";
  contentDisplay: ReadonlyArray<CollectionPreferencesProps.ContentDisplayItem>;
}

const PAGE_SIZES = [10, 20, 50];
const CHANGE_EVENT = "pve-access-table-preferences";
/** Fallback when localStorage isn't available (for example, in a private window with storage disabled). */
const memoryStore = new Map<string, string>();

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key) ?? memoryStore.get(key) ?? null;
  } catch {
    return memoryStore.get(key) ?? null;
  }
}

function parsePreferences(raw: string | null, defaults: TablePreferences): TablePreferences {
  if (!raw) return defaults;
  try {
    const stored = JSON.parse(raw) as Partial<TablePreferences>;
    const known = new Map(defaults.contentDisplay.map((item) => [item.id, item]));
    const storedDisplay = Array.isArray(stored.contentDisplay)
      ? stored.contentDisplay.filter((item): item is CollectionPreferencesProps.ContentDisplayItem => typeof item?.id === "string" && known.has(item.id) && typeof item.visible === "boolean")
      : [];
    const seen = new Set(storedDisplay.map((item) => item.id));
    return {
      pageSize: PAGE_SIZES.includes(Number(stored.pageSize)) ? Number(stored.pageSize) : defaults.pageSize,
      wrapLines: typeof stored.wrapLines === "boolean" ? stored.wrapLines : defaults.wrapLines,
      stripedRows: typeof stored.stripedRows === "boolean" ? stored.stripedRows : defaults.stripedRows,
      contentDensity: stored.contentDensity === "compact" || stored.contentDensity === "comfortable" ? stored.contentDensity : defaults.contentDensity,
      contentDisplay: [...storedDisplay, ...defaults.contentDisplay.filter((item) => !seen.has(item.id))],
    };
  } catch {
    return defaults;
  }
}

/** Table preferences persisted in localStorage per table. `defaults` must be a stable (module-level) object. */
export function useTablePreferences(storageKey: string, defaults: TablePreferences) {
  const subscribe = useCallback((notify: () => void) => {
    const onStorage = (event: StorageEvent) => { if (event.key === storageKey) notify(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener(CHANGE_EVENT, notify);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(CHANGE_EVENT, notify);
    };
  }, [storageKey]);
  const raw = useSyncExternalStore(subscribe, () => readStored(storageKey), () => null);
  const preferences = useMemo(() => parsePreferences(raw, defaults), [raw, defaults]);
  const setPreferences = useCallback((next: TablePreferences) => {
    const value = JSON.stringify(next);
    memoryStore.set(storageKey, value);
    try {
      window.localStorage.setItem(storageKey, value);
    } catch {
      // Storage is unavailable; the in-memory copy keeps the preferences for this session.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, [storageKey]);
  return [preferences, setPreferences] as const;
}

/** Default preferences for a table with the given columns; `hidden` columns start hidden. */
export function defaultPreferences(columnIds: string[], hidden: string[] = []): TablePreferences {
  return {
    pageSize: 20,
    wrapLines: false,
    stripedRows: false,
    contentDensity: "comfortable",
    contentDisplay: columnIds.map((id) => ({ id, visible: !hidden.includes(id) })),
  };
}

/** Collection preferences: page size, wrap lines, striped rows, content density, and column visibility and order. */
export function AccessTablePreferences({ preferences, onConfirm, columns, pageSizeLabel }: {
  preferences: TablePreferences;
  onConfirm: (preferences: TablePreferences) => void;
  columns: CollectionPreferencesProps.ContentDisplayOption[];
  /** Page size option template with a {count} placeholder, for example "{count} users". */
  pageSizeLabel: string;
}) {
  const { t } = useTranslation();
  return (
    <CollectionPreferences
      title={t("common.preferences")}
      confirmLabel={t("common.confirm")}
      cancelLabel={t("common.cancel")}
      preferences={preferences}
      onConfirm={({ detail }) => onConfirm({
        pageSize: detail.pageSize ?? preferences.pageSize,
        wrapLines: detail.wrapLines ?? preferences.wrapLines,
        stripedRows: detail.stripedRows ?? preferences.stripedRows,
        contentDensity: detail.contentDensity ?? preferences.contentDensity,
        contentDisplay: detail.contentDisplay ?? preferences.contentDisplay,
      })}
      pageSizePreference={{
        title: t("common.pageSize"),
        options: PAGE_SIZES.map((value) => ({ value, label: formatMessage(pageSizeLabel, { count: value }) })),
      }}
      wrapLinesPreference={{ label: t("common.wrapLines"), description: t("permissions.common.wrapLinesDescription") }}
      stripedRowsPreference={{ label: t("common.stripedRows"), description: t("permissions.common.stripedRowsDescription") }}
      contentDensityPreference={{ label: t("common.contentDensity"), description: t("permissions.common.contentDensityDescription") }}
      contentDisplayPreference={{ title: t("common.columnPreferences"), options: columns }}
    />
  );
}

/** Table props that follow the user's preferences. */
export function preferenceTableProps<T>(preferences: TablePreferences): Partial<TableProps<T>> {
  return {
    wrapLines: preferences.wrapLines,
    stripedRows: preferences.stripedRows,
    contentDensity: preferences.contentDensity,
    columnDisplay: preferences.contentDisplay,
  };
}

/** Selection labels for single- or multi-select tables. */
export function useSelectionLabels<T>(itemName: (item: T) => string): TableProps<T>["ariaLabels"] {
  const { t } = useTranslation();
  return {
    selectionGroupLabel: t("permissions.common.selectionGroup"),
    allItemsSelectionLabel: () => t("permissions.common.selectAll"),
    itemSelectionLabel: (_state, item) => formatMessage(t("permissions.common.selectItem"), { name: itemName(item) }),
  };
}

/** Page-level load error with a Retry action. */
export function LoadErrorAlert({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <Alert type="error" header={t("permissions.common.loadError")} action={<Button onClick={onRetry}>{t("common.retry")}</Button>}>
      {error}
    </Alert>
  );
}
