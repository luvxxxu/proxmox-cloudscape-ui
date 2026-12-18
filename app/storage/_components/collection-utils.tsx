"use client";

/**
 * Collection helpers shared by the datacenter table views (storage, network, backups, and pools):
 * persisted table preferences, the standard preferences modal, the `?search=` filter link that the
 * global search uses, and the absolute timestamp format.
 */
import { useCallback, useEffect, useEffectEvent, useMemo, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import CollectionPreferences, { type CollectionPreferencesProps } from "@cloudscape-design/components/collection-preferences";
import { EMPTY_VALUE } from "@/app/components/collection-states";
import { useTranslation } from "@/app/lib/use-translation";

export interface TablePreferences {
  pageSize: number;
  wrapLines: boolean;
  stripedRows: boolean;
  contentDensity: "comfortable" | "compact";
  contentDisplay: ReadonlyArray<CollectionPreferencesProps.ContentDisplayItem>;
}

const STORAGE_PREFIX = "pve-ui.table-preferences.";
const listeners = new Set<() => void>();
// Used when localStorage is unavailable (for example, blocked by the browser), so changes still apply for the session.
const memory = new Map<string, string>();

function readRaw(key: string): string | null {
  try {
    return memory.get(key) ?? window.localStorage.getItem(STORAGE_PREFIX + key);
  } catch {
    return memory.get(key) ?? null;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Merge stored preferences over the defaults. Unknown columns are dropped and new columns are appended. */
function parsePreferences(raw: string | null, defaults: TablePreferences): TablePreferences {
  if (!raw) return defaults;
  try {
    const stored = JSON.parse(raw) as Partial<TablePreferences>;
    const known = new Map(defaults.contentDisplay.map((item) => [item.id, item]));
    const storedDisplay = Array.isArray(stored.contentDisplay)
      ? stored.contentDisplay.filter((item) => item && typeof item.id === "string" && known.has(item.id)).map((item) => ({ id: item.id, visible: item.visible !== false }))
      : [];
    const seen = new Set(storedDisplay.map((item) => item.id));
    return {
      pageSize: typeof stored.pageSize === "number" && stored.pageSize > 0 ? stored.pageSize : defaults.pageSize,
      wrapLines: typeof stored.wrapLines === "boolean" ? stored.wrapLines : defaults.wrapLines,
      stripedRows: typeof stored.stripedRows === "boolean" ? stored.stripedRows : defaults.stripedRows,
      contentDensity: stored.contentDensity === "compact" ? "compact" : "comfortable",
      contentDisplay: [...storedDisplay, ...defaults.contentDisplay.filter((item) => !seen.has(item.id))],
    };
  } catch {
    return defaults;
  }
}

/** Table preferences persisted in localStorage. `defaults` must be a stable (module-level) object. */
export function usePersistedPreferences(key: string, defaults: TablePreferences): [TablePreferences, (next: TablePreferences) => void] {
  const raw = useSyncExternalStore(subscribe, () => readRaw(key), () => null);
  const preferences = useMemo(() => parsePreferences(raw, defaults), [raw, defaults]);
  const setPreferences = useCallback((next: TablePreferences) => {
    const value = JSON.stringify(next);
    memory.set(key, value);
    try {
      window.localStorage.setItem(STORAGE_PREFIX + key, value);
    } catch {
      // Keep the in-memory value only.
    }
    listeners.forEach((listener) => listener());
  }, [key]);
  return [preferences, setPreferences];
}

/** Standard preferences modal: page size, wrap lines, striped rows, compact mode, and column order and visibility. */
export function TablePreferencesModal({ preferences, onConfirm, pageSizeOptions, columnOptions }: {
  preferences: TablePreferences;
  onConfirm: (next: TablePreferences) => void;
  pageSizeOptions: ReadonlyArray<{ value: number; label: string }>;
  columnOptions: ReadonlyArray<CollectionPreferencesProps.ContentDisplayOption>;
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
      pageSizePreference={{ title: t("common.pageSize"), options: pageSizeOptions }}
      wrapLinesPreference={{ label: t("common.wrapLines"), description: t("storage.preferences.wrapLinesDescription") }}
      stripedRowsPreference={{ label: t("common.stripedRows"), description: t("storage.preferences.stripedRowsDescription") }}
      contentDensityPreference={{ label: t("storage.preferences.compactMode"), description: t("storage.preferences.compactModeDescription") }}
      contentDisplayPreference={{
        title: t("common.columnPreferences"),
        description: t("storage.preferences.columnPreferencesDescription"),
        options: columnOptions,
        dragHandleAriaLabel: t("storage.preferences.dragHandle"),
      }}
    />
  );
}

/**
 * Apply the `?search=` query parameter to a collection's text filter. The global search links
 * to collection pages this way (for example, /storage?search=local).
 */
export function useSearchParamFilter(setFiltering: (text: string) => void) {
  const search = useSearchParams().get("search");
  const apply = useEffectEvent((text: string) => setFiltering(text));
  useEffect(() => {
    if (search !== null) apply(search);
  }, [search]);
  return search;
}

/** Absolute timestamp in the console format: YYYY-MM-DD HH:mm:ss (24-hour, local time). */
export function formatTimestamp(epochSeconds?: number): string {
  if (!epochSeconds || !Number.isFinite(epochSeconds)) return EMPTY_VALUE;
  const date = new Date(epochSeconds * 1000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Header counter: "(n)", or "(selected/n)" when items are selected. */
/** Text filter count, with a singular form: "1 match", "3 matches". */
export function matchCountText(t: (key: string) => string, namespace: string, count: number): string {
  return t(count === 1 ? `${namespace}.matchCountOne` : `${namespace}.matchCount`).replace("{count}", String(count));
}

export function collectionCounter(selected: number, total: number): string {
  return selected > 0 ? `(${selected}/${total})` : `(${total})`;
}
