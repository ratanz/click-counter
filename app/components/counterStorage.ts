// Persistent count store backed by localStorage with SSR-safe hydration via useSyncExternalStore.

import { useSyncExternalStore } from "react";

const COUNT_STORAGE_KEY = "click-counter:count";
const STORAGE_CHANGE_EVENT = "click-counter:count-change";

let memoryCount = 0;

function parseStoredCount(raw: string | null): number {
  if (raw === null) return 0;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

export function getPersistedCount(): number {
  if (typeof window === "undefined") {
    return 0;
  }

  try {
    const raw = window.localStorage.getItem(COUNT_STORAGE_KEY);
    if (raw === null) {
      return memoryCount;
    }
    const parsed = parseStoredCount(raw);
    memoryCount = parsed;
    return parsed;
  } catch {
    return memoryCount;
  }
}

export function updatePersistedCount(
  updater: number | ((prev: number) => number)
): number {
  const prev = getPersistedCount();
  const rawNext = typeof updater === "function" ? updater(prev) : updater;
  const next = Number.isFinite(rawNext) ? Math.max(0, Math.floor(rawNext)) : 0;

  memoryCount = next;

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(COUNT_STORAGE_KEY, String(next));
    } catch {
      // Ignore quota / private-browsing storage errors; memoryCount still preserves the session value.
    }
    window.dispatchEvent(new Event(STORAGE_CHANGE_EVENT));
  }

  return next;
}

function subscribeToCount(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === COUNT_STORAGE_KEY) {
      callback();
    }
  };

  window.addEventListener(STORAGE_CHANGE_EVENT, callback);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(STORAGE_CHANGE_EVENT, callback);
    window.removeEventListener("storage", handleStorage);
  };
}

/**
 * Hydration-safe persisted counter hook backed by localStorage.
 */
export function usePersistedCount(): number {
  return useSyncExternalStore(
    subscribeToCount,
    getPersistedCount,
    () => 0
  );
}
