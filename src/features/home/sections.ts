import type { HomeSection } from "@/db/types";

export const HOME_SECTIONS: readonly HomeSection[] = ["timers", "oneTap", "care", "today"];

/** Every section exactly once, in the saved order; unknown ids are dropped and missing ones appended. */
export function normalizeOrder(value: unknown): HomeSection[] {
  const saved = Array.isArray(value) ? value.filter((v): v is HomeSection => HOME_SECTIONS.includes(v as HomeSection)) : [];
  const unique = [...new Set(saved)];
  return [...unique, ...HOME_SECTIONS.filter((s) => !unique.includes(s))];
}

/** Moves one section up (-1) or down (+1); out-of-range moves leave the order unchanged. */
export function moveSection(order: HomeSection[], id: HomeSection, step: -1 | 1): HomeSection[] {
  const from = order.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
