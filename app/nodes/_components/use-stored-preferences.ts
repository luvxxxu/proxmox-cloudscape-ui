"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { CollectionPreferencesProps } from "@cloudscape-design/components/collection-preferences";

export interface TablePreferences {
  pageSize: number;
  wrapLines: boolean;
  stripedRows: boolean;
  contentDensity: "comfortable" | "compact";
  contentDisplay: ReadonlyArray<CollectionPreferencesProps.ContentDisplayItem>;
}

const CHANGE_EVENT = "pve-table-preferences-change";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

// Fallback when localStorage is unavailable (for example, blocked storage in a private window).
const memory = new Map<string, string>();

function read(key: string): string | null {
  if (memory.has(key)) return memory.get(key) ?? null;
  try { return window.localStorage.getItem(key); } catch { return null; }
}

/** Merge stored preferences with the defaults so columns added later still appear. */
function merge(defaults: TablePreferences, raw: string | null): TablePreferences {
  if (!raw) return defaults;
  try {
    const stored = JSON.parse(raw) as Partial<TablePreferences>;
    const known = new Set(defaults.contentDisplay.map((item) => item.id));
    const display = Array.isArray(stored.contentDisplay)
      ? stored.contentDisplay.filter((item) => item && known.has(item.id)).map((item) => ({ id: item.id, visible: !!item.visible }))
      : [];
    const missing = defaults.contentDisplay.filter((item) => !display.some((entry) => entry.id === item.id));
    return {
      pageSize: typeof stored.pageSize === "number" && stored.pageSize > 0 ? stored.pageSize : defaults.pageSize,
      wrapLines: typeof stored.wrapLines === "boolean" ? stored.wrapLines : defaults.wrapLines,
      stripedRows: typeof stored.stripedRows === "boolean" ? stored.stripedRows : defaults.stripedRows,
      contentDensity: stored.contentDensity === "compact" || stored.contentDensity === "comfortable" ? stored.contentDensity : defaults.contentDensity,
      contentDisplay: [...display, ...missing],
    };
  } catch {
    return defaults;
  }
}

/** Collection preferences persisted in localStorage. The server render and first client render use the defaults. */
export function useStoredPreferences(key: string, defaults: TablePreferences): [TablePreferences, (next: TablePreferences) => void] {
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null);
  const preferences = useMemo(() => merge(defaults, raw), [defaults, raw]);
  const update = useCallback((next: TablePreferences) => {
    const value = JSON.stringify(next);
    try { window.localStorage.setItem(key, value); memory.delete(key); } catch { memory.set(key, value); }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, [key]);
  return [preferences, update];
}
