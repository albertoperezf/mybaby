import type { Bath, Diaper, DiaperType, Feeding, Medication } from "@/db/types";
import { isMilkFeeding } from "@/db/types";
import { bathDetails } from "@/features/bath/logic";
import { formatDose, translateMedUnit } from "@/features/medications/logic";
import { formatDurationShort } from "@/features/timers/timer-store";
import type { TFn } from "@/i18n";
import { formatClock } from "@/lib/time";
import { formatVolume } from "@/lib/units";

export interface DaySummaryInput {
  babyName: string;
  dayLabel: string;
  feedings: Feeding[];
  diapers: Diaper[];
  medications: Medication[];
  baths?: Bath[];
  sleep: { totalSec: number; count: number };
  unit: "oz" | "ml";
  locale: string;
  t: TFn;
}

const TYPES: DiaperType[] = ["wet", "dirty", "both", "dry"];

/** Plain-text recap of one day, meant to be pasted or shared with a partner, nanny or doctor. */
export function buildDaySummary(i: DaySummaryInput): string {
  const { t, locale } = i;
  const lines: string[] = [t("summary.title", { name: i.babyName, day: i.dayLabel })];
  const byTime = <T extends { at: number }>(rows: T[]) => [...rows].sort((a, b) => a.at - b.at);

  const milk = byTime(i.feedings.filter(isMilkFeeding));
  if (milk.length) {
    const ml = milk.reduce((sum, f) => sum + (f.kind === "bottle" ? (f.amountMl ?? 0) : 0), 0);
    lines.push(t("summary.milk", { n: milk.length, amount: ml > 0 ? ` · ${formatVolume(ml, i.unit)}` : "" }));
    const breast = milk.filter((f) => f.kind === "breast");
    if (breast.length) {
      const sec = breast.reduce((sum, f) => sum + (f.durationSec ?? 0), 0);
      lines.push(t("summary.breast", { n: breast.length, time: sec ? formatDurationShort(sec) : "-" }));
    }
    lines.push(t("summary.lastFeed", { at: formatClock(milk[milk.length - 1].at, locale) }));
  }

  const pump = i.feedings.filter((f) => f.kind === "pump");
  if (pump.length) {
    const ml = pump.reduce((sum, f) => sum + (f.amountMl ?? 0), 0);
    lines.push(t("summary.pump", { n: pump.length, amount: ml > 0 ? ` · ${formatVolume(ml, i.unit)}` : "" }));
  }

  const solids = byTime(i.feedings.filter((f) => f.kind === "solid" && f.food));
  if (solids.length) {
    const foods = solids.map((f) => `${f.food}${f.firstTime ? ` (${t("food.firstTime").toLowerCase()})` : ""}${f.reaction && f.reaction !== "none" ? ` [${t(`food.reaction.${f.reaction}`).toLowerCase()}]` : ""}`);
    lines.push(t("summary.solids", { foods: foods.join(", ") }));
  }

  if (i.diapers.length) {
    const counts = TYPES.map((type) => ({ type, n: i.diapers.filter((d) => d.type === type).length })).filter((c) => c.n > 0);
    lines.push(t("summary.diapers", { n: i.diapers.length, breakdown: counts.map((c) => `${c.n} ${t(`diaper.${c.type}`).toLowerCase()}`).join(", ") }));
    if (i.diapers.some((d) => d.rash)) lines.push(t("summary.rash"));
    const last = byTime(i.diapers).at(-1);
    if (last) lines.push(t("summary.lastDiaper", { at: formatClock(last.at, locale) }));
  }

  if (i.sleep.totalSec > 0) {
    lines.push(t("summary.sleep", { total: formatDurationShort(i.sleep.totalSec), n: i.sleep.count }));
  }

  if (i.medications.length) {
    const meds = byTime(i.medications).map((m) => `${m.name} ${formatDose(m.dose, translateMedUnit(m.unit, t))} (${formatClock(m.at, locale)})`);
    lines.push(t("summary.meds", { list: meds.join(", ") }));
  }

  const baths = byTime(i.baths ?? []);
  if (baths.length === 1) lines.push(t("summary.bath", { at: formatClock(baths[0].at, locale), details: bathDetails(baths[0], t).toLowerCase() }));
  else if (baths.length > 1) lines.push(t("summary.baths", { n: baths.length }));

  if (lines.length === 1) lines.push(t("summary.none"));
  lines.push("", t("summary.footer"));
  return lines.join("\n");
}
