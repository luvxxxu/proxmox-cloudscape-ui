"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import CollectionPreferences, { type CollectionPreferencesProps } from "@cloudscape-design/components/collection-preferences";
import { useTranslation } from "@/app/lib/use-translation";
import { formatMessage } from "@/app/components/collection-states";

export interface TablePreferencesState {
  pageSize: number;
  wrapLines: boolean;
  stripedRows: boolean;
  contentDensity: "comfortable" | "compact";
  contentDisplay: ReadonlyArray<CollectionPreferencesProps.ContentDisplayItem>;
}

export interface PreferenceColumn {
  id: string;
  label: string;
  alwaysVisible?: boolean;
  defaultHidden?: boolean;
}

const STORAGE_PREFIX = "pve-table-preferences:";
const CHANGE_EVENT = "pve-table-preferences-change";
const PAGE_SIZES = [10, 20, 50, 100];

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(STORAGE_PREFIX + key);
  } catch {
    return null;
  }
}

function mergePreferences(columns: readonly PreferenceColumn[], raw: string | null): TablePreferencesState {
  const defaults: TablePreferencesState = {
    pageSize: 20,
    wrapLines: false,
    stripedRows: false,
    contentDensity: "comfortable",
    contentDisplay: columns.map((column) => ({ id: column.id, visible: !column.defaultHidden })),
  };
  if (!raw) return defaults;
  try {
    const saved = JSON.parse(raw) as Partial<TablePreferencesState>;
    const known = new Set(columns.map((column) => column.id));
    const savedDisplay = (Array.isArray(saved.contentDisplay) ? saved.contentDisplay : []).filter((item) => item && known.has(item.id));
    const savedIds = new Set(savedDisplay.map((item) => item.id));
    return {
      pageSize: PAGE_SIZES.includes(Number(saved.pageSize)) ? Number(saved.pageSize) : defaults.pageSize,
      wrapLines: typeof saved.wrapLines === "boolean" ? saved.wrapLines : defaults.wrapLines,
      stripedRows: typeof saved.stripedRows === "boolean" ? saved.stripedRows : defaults.stripedRows,
      contentDensity: saved.contentDensity === "compact" ? "compact" : "comfortable",
      // Keep the saved order and visibility, and append columns added since the preferences were saved.
      contentDisplay: [...savedDisplay, ...defaults.contentDisplay.filter((item) => !savedIds.has(item.id))],
    };
  } catch {
    return defaults;
  }
}

/**
 * Collection preferences persisted in localStorage per table. Reads through useSyncExternalStore so
 * server rendering and hydration use the defaults and the saved values apply right after.
 */
export function usePersistentPreferences(storageKey: string, columns: readonly PreferenceColumn[]) {
  const raw = useSyncExternalStore(subscribe, () => readStorage(storageKey), () => null);
  const signature = columns.map((column) => `${column.id}:${column.defaultHidden ? 0 : 1}`).join(",");
  // The signature captures everything mergePreferences reads from the column list.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const preferences = useMemo(() => mergePreferences(columns, raw), [signature, raw]);
  const setPreferences = useCallback((next: TablePreferencesState) => {
    try {
      window.localStorage.setItem(STORAGE_PREFIX + storageKey, JSON.stringify(next));
    } catch {
      /* Storage can be unavailable (private mode); preferences then last for the session only. */
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, [storageKey]);
  return [preferences, setPreferences] as const;
}

/** Standard collection preferences: page size, wrap lines, striped rows, content density, and column visibility/order. */
export function TablePreferences({ preferences, onChange, columns, pageSizeLabel }: {
  preferences: TablePreferencesState;
  onChange: (next: TablePreferencesState) => void;
  columns: readonly PreferenceColumn[];
  /** Template such as "{count} rules". */
  pageSizeLabel: string;
}) {
  const { t } = useTranslation();
  return (
    <CollectionPreferences
      title={t("common.preferences")}
      confirmLabel={t("common.confirm")}
      cancelLabel={t("common.cancel")}
      preferences={preferences}
      onConfirm={({ detail }) => onChange({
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
      wrapLinesPreference={{ label: t("common.wrapLines"), description: t("cluster.table.wrapLinesDescription") }}
      stripedRowsPreference={{ label: t("common.stripedRows"), description: t("cluster.table.stripedRowsDescription") }}
      contentDensityPreference={{ label: t("cluster.table.compactMode"), description: t("cluster.table.compactModeDescription") }}
      contentDisplayPreference={{
        title: t("common.columnPreferences"),
        description: t("cluster.table.columnPreferencesDescription"),
        options: columns.map((column) => ({ id: column.id, label: column.label, alwaysVisible: column.alwaysVisible })),
      }}
    />
  );
}
