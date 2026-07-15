"use client";

import { useMemo, useSyncExternalStore } from "react";

export type StoredUser = {
  user_name?: string | null;
  user_username?: string | null;
  user_role?: string | null;
};

function subscribe(onStoreChange: () => void) {
  function handleStorage(event: StorageEvent) {
    if (!event.key || event.key === "user") {
      onStoreChange();
    }
  }

  window.addEventListener("storage", handleStorage);
  return () => window.removeEventListener("storage", handleStorage);
}

function getStoredUserSnapshot() {
  return window.localStorage.getItem("user") || "";
}

function getServerUserSnapshot() {
  return "";
}

export function useStoredUser() {
  const raw = useSyncExternalStore(
    subscribe,
    getStoredUserSnapshot,
    getServerUserSnapshot
  );

  return useMemo<StoredUser | null>(() => {
    if (!raw) return null;

    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return null;
      }
      return parsed as StoredUser;
    } catch {
      return null;
    }
  }, [raw]);
}
