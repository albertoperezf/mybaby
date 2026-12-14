import type { Bath, BathType } from "@/db/types";
import type { TFn } from "@/i18n";
import { addLogicalDays, dayKey, startOfLogicalDay } from "@/lib/time";

/** Sponge baths are advised until the cord stump falls off, usually within the first one to two weeks. */
export const CORD_DAYS = 14;
export const BATH_INTERVALS = [1, 2, 3] as const;
export const BATH_DURATIONS = [5, 10, 15, 20] as const;

/** Newborns default to a sponge bath; after that, whatever the family used last (a tub to start). */
export function defaultBathType(ageDays: number, last?: BathType): BathType {
  if (ageDays < CORD_DAYS) return "sponge";
  return last ?? "tub";
}

export interface BathDay {
  key: string;
  start: number;
  count: number;
}

/** The last seven logical days (oldest first) with how many baths each had. */
export function bathWeek(baths: Bath[], opts: { tz: string; dayStartHour: number; now: number }): { days: BathDay[]; total: number } {
  const todayStart = startOfLogicalDay(opts.now, opts.tz, opts.dayStartHour);
  const days: BathDay[] = [];
  for (let i = 6; i >= 0; i--) {
    const start = addLogicalDays(todayStart, opts.tz, -i);
    days.push({ key: dayKey(start, opts.tz, opts.dayStartHour), start, count: 0 });
  }
  const byKey = new Map(days.map((d) => [d.key, d]));
  for (const b of baths) {
    if (b.at > opts.now + 5 * 60_000) continue;
    const slot = byKey.get(dayKey(b.at, b.tz, opts.dayStartHour));
    if (slot) slot.count += 1;
  }
  return { days, total: days.reduce((n, d) => n + d.count, 0) };
}

/** "Tub · hair washed · 10 min": the short description used in lists, the timeline and summaries. */
export function bathDetails(b: Pick<Bath, "type" | "hairWashed" | "durationMin">, t: TFn): string {
  return [t(`bath.type.${b.type}`), b.hairWashed ? t("bath.hairShort") : "", b.durationMin ? t("bath.minutes", { n: b.durationMin }) : ""]
    .filter(Boolean)
    .join(" · ");
}

/** Products, skin notes and mood, for search and the Log's detail line. */
export function bathExtras(b: Pick<Bath, "products" | "skin" | "mood">, t: TFn): string {
  return [
    ...(b.products ?? []).map((p) => t(`bath.product.${p}`)),
    ...(b.skin ?? []).map((s) => t(`bath.skin.${s}`)),
    b.mood ? t(`bath.mood.${b.mood}`) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
