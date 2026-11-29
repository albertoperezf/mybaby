import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/schema";
import { addBaby } from "@/db/repo";
import type { Medication } from "@/db/types";
import { defaultVitaminDDose, isVitaminD, shouldShowVitaminD, vitaminDWeek } from "@/features/vitamind/logic";
import { findVitaminDReminder, setVitaminDReminder } from "@/features/vitamind/reminder";

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("daily Vitamin D logic", () => {
  it("recognizes English and Spanish Vitamin D names", () => {
    expect(isVitaminD({ name: "Vitamin D" })).toBe(true);
    expect(isVitaminD({ name: "Vitamina D" })).toBe(true);
    expect(isVitaminD({ name: "  vit d " })).toBe(true);
    expect(isVitaminD({ name: "Acetaminophen" })).toBe(false);
  });

  it("auto-shows under 12 months and respects explicit overrides", () => {
    expect(shouldShowVitaminD({ birthDate: "2026-06-01" }, "2026-10-01")).toBe(true);
    expect(shouldShowVitaminD({ birthDate: "2025-01-01" }, "2026-06-01")).toBe(false);
    expect(shouldShowVitaminD({ birthDate: "2026-06-01", vitaminD: false }, "2026-10-01")).toBe(false);
    expect(shouldShowVitaminD({ birthDate: "2024-01-01", vitaminD: true }, "2026-06-01")).toBe(true);
  });

  it("computes 7-day dots, today status, streak, and default dose", () => {
    const now = Date.UTC(2026, 5, 10, 15, 0, 0);
    const base = { babyId: "b1", tz: "UTC", createdAt: 0, updatedAt: 0 };
    const meds: Medication[] = [
      { ...base, id: "m1", name: "Vitamin D", dose: 400, unit: "IU", at: Date.UTC(2026, 5, 8, 9, 0) },
      { ...base, id: "m2", name: "Vitamin D", dose: 1, unit: "drops", at: Date.UTC(2026, 5, 9, 9, 0) },
      { ...base, id: "m3", name: "Vitamina D", dose: 1, unit: "drops", at: Date.UTC(2026, 5, 10, 9, 30) },
      { ...base, id: "m4", name: "Saline drops", dose: 2, unit: "drops", at: Date.UTC(2026, 5, 10, 10, 0) },
    ];

    expect(defaultVitaminDDose([])).toEqual({ dose: 400, unit: "IU" });
    expect(defaultVitaminDDose(meds)).toEqual({ dose: 1, unit: "drops" });

    const week = vitaminDWeek(meds, { tz: "UTC", dayStartHour: 0, now });
    expect(week.days).toHaveLength(7);
    expect(week.daysGiven).toBe(3);
    expect(week.streak).toBe(3);
    expect(week.todayMed?.id).toBe("m3");
  });

  it("creates, disables, and re-enables the daily Vitamin D reminder without duplicating", async () => {
    const baby = await addBaby({ name: "Ada", birthDate: "2026-05-01" });
    await setVitaminDReminder(baby.id, true, "Vitamin D for Ada");
    let all = await db.reminders.toArray();
    expect(all).toHaveLength(1);
    expect(findVitaminDReminder(all, baby.id)?.enabled).toBe(true);

    await setVitaminDReminder(baby.id, false, "Vitamin D for Ada");
    all = await db.reminders.toArray();
    expect(all).toHaveLength(1);
    expect(findVitaminDReminder(all, baby.id)?.enabled).toBe(false);

    await setVitaminDReminder(baby.id, true, "Vitamin D for Ada");
    all = await db.reminders.toArray();
    expect(all).toHaveLength(1);
    expect(findVitaminDReminder(all, baby.id)?.enabled).toBe(true);
  });
});
