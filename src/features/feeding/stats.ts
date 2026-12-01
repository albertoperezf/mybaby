import type { Diaper, Feeding, Sleep } from "@/db/types";
import { isMilkFeeding } from "@/db/types";
import { MIN, addLogicalDays, dayKey, startOfLogicalDay } from "@/lib/time";

export interface DaySummary {
  key: string;
  start: number;
  ml: number;
  feedings: number;
  diapers: number;
}

/** One entry per logical day, oldest first, ending with the day containing `now`. */
export function summarizeDays(
  feedings: Feeding[],
  diapers: Diaper[],
  opts: { days: number; tz: string; dayStartHour: number; now: number },
): DaySummary[] {
  const todayStart = startOfLogicalDay(opts.now, opts.tz, opts.dayStartHour);
  const out: DaySummary[] = [];
  for (let i = opts.days - 1; i >= 0; i--) {
    const start = addLogicalDays(todayStart, opts.tz, -i);
    out.push({ key: dayKey(start, opts.tz, opts.dayStartHour), start, ml: 0, feedings: 0, diapers: 0 });
  }
  const byKey = new Map(out.map((d) => [d.key, d]));
  for (const f of feedings) {
    if (!isMilkFeeding(f)) continue;
    const d = byKey.get(dayKey(f.at, f.tz, opts.dayStartHour));
    if (!d) continue;
    d.feedings += 1;
    d.ml += f.amountMl ?? 0;
  }
  for (const x of diapers) {
    const d = byKey.get(dayKey(x.at, x.tz, opts.dayStartHour));
    if (d) d.diapers += 1;
  }
  return out;
}

/** Mean gap between consecutive feedings, ignoring gaps longer than `maxGapMin` (e.g. a missed log). */
export function averageIntervalMin(feedings: Feeding[], maxGapMin = 12 * 60): number | null {
  const times = feedings
    .filter(isMilkFeeding)
    .map((f) => f.at)
    .sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let i = 1; i < times.length; i++) {
    const gap = (times[i] - times[i - 1]) / MIN;
    if (gap > 0 && gap <= maxGapMin) gaps.push(gap);
  }
  return gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
}

/** Seconds slept inside each logical day of `days` (a sleep crossing midnight counts toward both days). */
/** Sleep periods as non-overlapping [start, end] spans (a running sleep ends at `now`), so overlapping entries aren't counted twice. */
export function mergedSleepSpans(sleeps: Sleep[], now: number): [number, number][] {
  const spans = sleeps
    .map((s): [number, number] => [s.startedAt, Math.min(s.endedAt ?? now, now)])
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const span of spans) {
    const last = out[out.length - 1];
    if (last && span[0] <= last[1]) last[1] = Math.max(last[1], span[1]);
    else out.push([...span]);
  }
  return out;
}

/** Milliseconds of `spans` that fall inside [from, to). */
export function overlapMs(spans: [number, number][], from: number, to: number): number {
  let ms = 0;
  for (const [a, b] of spans) {
    const lo = Math.max(a, from);
    const hi = Math.min(b, to);
    if (hi > lo) ms += hi - lo;
  }
  return ms;
}

export function sleepSecondsByDay(sleeps: Sleep[], days: DaySummary[], opts: { tz: string; now: number }): number[] {
  const spans = mergedSleepSpans(sleeps, opts.now);
  return days.map((day, i) => {
    const end = days[i + 1]?.start ?? addLogicalDays(day.start, opts.tz, 1);
    return Math.round(overlapMs(spans, day.start, end) / 1000);
  });
}

/** Average daily volume across days that have data. */
export function averageDailyMl(days: DaySummary[]): number | null {
  const withData = days.filter((d) => d.ml > 0);
  return withData.length ? withData.reduce((a, d) => a + d.ml, 0) / withData.length : null;
}

/** Total sleep seconds (overlaps counted once) and session count overlapping `[dayStart, now]`. */
export function summarizeSleepToday(sleeps: Sleep[], dayStart: number, now: number): { totalSec: number; count: number } {
  const count = sleeps.filter((s) => (s.endedAt ?? now) > dayStart && s.startedAt < now && Math.min(s.endedAt ?? now, now) > Math.max(s.startedAt, dayStart)).length;
  const totalMs = overlapMs(mergedSleepSpans(sleeps, now), dayStart, now);
  return { totalSec: Math.round(totalMs / 1000), count };
}
