export type LogFilter = "all" | "feed" | "diaper" | "sleep" | "med" | "bath";
export type LogKind = Exclude<LogFilter, "all">;

export const matchesFilter = (kind: LogKind, filter: LogFilter) => filter === "all" || kind === filter;

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Every word typed must appear somewhere in the entry's text (case and accent insensitive). */
export function matchesQuery(haystack: string, query: string): boolean {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const text = fold(haystack);
  return terms.every((term) => text.includes(term));
}

const DAY_MS = 86_400_000;
export const MAX_LOG_DAYS = 3650;

/** Local midnight of a `yyyy-MM-dd` string, or undefined if it isn't a valid date. */
export function localDateStart(iso: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return undefined;
  const ts = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  return Number.isNaN(ts) ? undefined : ts;
}

/** How many days of history must be loaded so that `iso` is included (never fewer than `current`). */
export function daysToReach(iso: string, now: number, current: number): number {
  const start = localDateStart(iso);
  if (start === undefined) return current;
  const needed = Math.ceil((now - start) / DAY_MS) + 2;
  return Math.min(MAX_LOG_DAYS, Math.max(current, needed));
}
