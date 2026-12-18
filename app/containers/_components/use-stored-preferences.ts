"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Table preferences persisted in localStorage. The hook returns the raw stored JSON string so that the
 * snapshot is stable between renders; callers parse it and merge it with their own defaults.
 */
const CHANGE_EVENT = "pve-table-preferences-change";
const volatile = new Map<string, string>();

function read(key: string): string | null {
  if (volatile.has(key)) return volatile.get(key) ?? null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function useStoredPreferences(key: string): [string | null, (value: unknown) => void] {
  const subscribe = useCallback((callback: () => void) => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) callback();
    };
    window.addEventListener(CHANGE_EVENT, callback);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, callback);
      window.removeEventListener("storage", onStorage);
    };
  }, [key]);
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null);
  const save = useCallback((value: unknown) => {
    const serialized = JSON.stringify(value);
    try {
      localStorage.setItem(key, serialized);
      volatile.delete(key);
    } catch {
      volatile.set(key, serialized);
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, [key]);
  return [raw, save];
}
