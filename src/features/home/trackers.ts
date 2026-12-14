import type { HomeTracker } from "@/db/types";

export const HOME_TRACKERS: readonly HomeTracker[] = ["feed", "diaper", "nap", "bath"];
/** The hero row fits three rings. */
export const MAX_TRACKERS = 3;

/** Valid, de-duplicated, in the fixed display order, at most three; never empty. */
export function normalizeTrackers(value: unknown): HomeTracker[] {
  const chosen = Array.isArray(value) ? value : [];
  const out = HOME_TRACKERS.filter((id) => chosen.includes(id)).slice(0, MAX_TRACKERS);
  return out.length > 0 ? out : ["feed"];
}

/** Turns one tracker on or off. The last remaining tracker cannot be turned off, and a fourth can't be added. */
export function toggleTracker(current: HomeTracker[], id: HomeTracker, on: boolean): HomeTracker[] {
  if (on && !current.includes(id) && current.length >= MAX_TRACKERS) return current;
  const next = on ? [...current, id] : current.filter((t) => t !== id);
  return normalizeTrackers(next.length === 0 ? current : next);
}

/** Typical awake time before a baby is ready for the next nap, by age. A guide, not a rule. */
export function awakeWindowMin(ageDays: number): number {
  if (ageDays < 28) return 60;
  if (ageDays < 90) return 90;
  if (ageDays < 180) return 120;
  if (ageDays < 270) return 150;
  return 180;
}

export const DIAPER_INTERVALS = [120, 180, 240] as const;
/** 0 means "automatic by age". */
export const NAP_WINDOWS = [0, 60, 90, 120, 180] as const;
