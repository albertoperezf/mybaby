/**
 * Version stamps for synced rows (`updatedAt`), kept as a hybrid logical clock: a local edit is always
 * stamped later than every version this device has already seen. So when a partner's phone clock runs
 * ahead, an edit made after seeing theirs still wins, instead of looking older and being dropped.
 * Stamps stay plain milliseconds, so existing rows, backups and older app versions keep working.
 */

const KEY = "mbl-clock";
/** A partner clock further ahead than this is treated as wrong and not followed. */
export const MAX_DRIFT_MS = 24 * 60 * 60_000;

let memory = 0;

// Shared through localStorage so every open tab follows the same clock.
function read(): number {
  try {
    const stored = Number(globalThis.localStorage?.getItem(KEY));
    if (Number.isFinite(stored) && stored > memory) memory = stored;
  } catch {
    // storage blocked: the in-memory value still works for this tab
  }
  return memory;
}

function write(value: number): void {
  memory = value;
  try {
    globalThis.localStorage?.setItem(KEY, String(value));
  } catch {
    // ignore
  }
}

/** The `updatedAt` for a local write. */
export function nextVersion(now = Date.now()): number {
  const value = Math.max(now, read() + 1);
  write(value);
  return value;
}

/** Remembers a version received from a partner so later local edits sort after it. */
export function observeVersion(version: number, now = Date.now()): void {
  if (!Number.isFinite(version)) return;
  const capped = Math.min(version, now + MAX_DRIFT_MS);
  if (capped > read()) write(capped);
}

/** Test helper. */
export function resetClock(): void {
  memory = 0;
  try {
    globalThis.localStorage?.removeItem(KEY);
  } catch {
    // ignore
  }
}
