import { BATH_PRODUCTS, type Bath, type BathProduct, type BathType } from "@/db/types";
import type { TFn } from "@/i18n";
import { addLogicalDays, dayKey, startOfLogicalDay } from "@/lib/time";

/** Sponge baths are advised until the cord stump falls off, usually within the first one to two weeks. */
export const CORD_DAYS = 14;
export const BATH_INTERVALS = [1, 2, 3] as const;
export const BATH_DURATIONS = [5, 10, 15, 20] as const;

/** The family's chosen default wins; otherwise newborns get a sponge bath and older babies whatever was used last (a tub to start). */
export function defaultBathType(ageDays: number, last?: BathType, preferred?: BathType | ""): BathType {
  if (preferred) return preferred;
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

export interface BathReport {
  count: number;
  perWeek: number;
  hairWashed: number;
  /** Products in a fixed order, with how many baths used each. */
  products: { product: BathProduct; n: number }[];
  /** Baths with a skin observation, newest first: what a pediatrician looks at. */
  skinNotes: Bath[];
}

/** Summary for the pediatrician report over `days` days. */
export function bathReport(baths: Bath[], days: number): BathReport {
  const count = baths.length;
  return {
    count,
    perWeek: Math.round((count / days) * 7 * 10) / 10,
    hairWashed: baths.filter((b) => b.hairWashed).length,
    products: BATH_PRODUCTS.map((product) => ({ product, n: baths.filter((b) => b.products?.includes(product)).length })).filter((p) => p.n > 0),
    skinNotes: baths.filter((b) => b.skin?.length).sort((a, b) => b.at - a.at),
  };
}
