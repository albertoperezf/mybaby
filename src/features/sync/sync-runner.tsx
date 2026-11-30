"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect } from "react";
import { db } from "@/db/schema";

/**
 * Keeps shared babies in sync while the app is open. The sync engine (zod, crypto) is only
 * downloaded once a baby is actually shared, so everyone else never pays for it.
 */
export function SyncRunner() {
  const shares = useLiveQuery(() => db.shares.count(), []);
  const active = (shares ?? 0) > 0;

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    void import("./runtime").then(({ sync }) => {
      if (!cancelled) stop = sync.start();
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [active]);

  return null;
}
