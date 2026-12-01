import type { Baby, Medication } from "@/db/types";
import { addLogicalDays, dayKey, startOfLogicalDay } from "@/lib/time";
import { ageInDays } from "@/lib/who";

export interface VitaminDDay {
  key: string;
  start: number;
  given: boolean;
  med?: Medication;
}

export interface VitaminDWeek {
  days: VitaminDDay[];
  todayMed: Medication | null;
  daysGiven: number;
  streak: number;
}

export function isVitaminD(med: Pick<Medication, "name">): boolean {
  const n = med.name.trim().toLowerCase().replace(/\s+/g, " ");
  return n.includes("vitamin d") || n.includes("vitamina d") || n === "vit d" || n === "vit. d";
}

/** Auto-shows the daily card while baby is under 12 months unless explicitly toggled on/off. */
export function shouldShowVitaminD(baby: Pick<Baby, "birthDate" | "vitaminD">, todayIso: string): boolean {
  if (baby.vitaminD !== undefined) return baby.vitaminD;
  const age = ageInDays(baby.birthDate, todayIso);
  return age >= 0 && age < 366;
}

/** Picks the baby's most recent Vitamin D dose & unit, defaulting to 400 IU. */
export function defaultVitaminDDose(meds: Medication[]): { dose: number; unit: string } {
  const latest = [...meds]
    .filter(isVitaminD)
    .sort((a, b) => b.at - a.at)[0];
  return latest ? { dose: latest.dose, unit: latest.unit } : { dose: 400, unit: "IU" };
}

/** Computes a 7-day Vitamin D check-in strip (oldest → today) and current streak. */
export function vitaminDWeek(
  meds: Medication[],
  opts: { tz: string; dayStartHour: number; now: number },
): VitaminDWeek {
  const todayStart = startOfLogicalDay(opts.now, opts.tz, opts.dayStartHour);
  const days: VitaminDDay[] = [];
  for (let i = 6; i >= 0; i--) {
    const start = addLogicalDays(todayStart, opts.tz, -i);
    days.push({ key: dayKey(start, opts.tz, opts.dayStartHour), start, given: false });
  }
  const byKey = new Map(days.map((d) => [d.key, d]));

  // A dose logged for later today doesn't count as given yet (slack covers a `now` that is up to a minute stale).
  const vitMeds = [...meds].filter((m) => isVitaminD(m) && m.at <= opts.now + 5 * 60_000).sort((a, b) => a.at - b.at);
  for (const m of vitMeds) {
    const slot = byKey.get(dayKey(m.at, m.tz, opts.dayStartHour));
    if (slot) {
      slot.given = true;
      slot.med = m;
    }
  }

  const todaySlot = days[days.length - 1];
  const daysGiven = days.filter((d) => d.given).length;

  // Count consecutive given days ending today (or yesterday if today hasn't been logged yet).
  let streak = 0;
  let idx = todaySlot.given ? days.length - 1 : days.length - 2;
  while (idx >= 0 && days[idx].given) {
    streak += 1;
    idx -= 1;
  }

  return {
    days,
    todayMed: todaySlot.med ?? null,
    daysGiven,
    streak,
  };
}
