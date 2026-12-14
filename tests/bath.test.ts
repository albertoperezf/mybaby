import { describe, expect, it } from "vitest";
import { db } from "@/db/schema";
import { addBaby, addBaths, deleteBabyForever, softDelete } from "@/db/repo";
import type { Bath } from "@/db/types";
import { bathSchema } from "@/db/zod";
import { buildBackup, buildCsv } from "@/features/backup/export";
import { detectCsvKind, importBackupText, importCsvText } from "@/features/backup/import";
import { bathDetails, bathExtras, bathReport, bathWeek, defaultBathType } from "@/features/bath/logic";
import { normalizeTrackers, toggleTracker } from "@/features/home/trackers";
import { buildDaySummary } from "@/features/summary/day-summary";
import { SYNC_TABLES } from "@/features/sync/engine";
import type { TFn } from "@/i18n";
import { en } from "@/i18n/messages/en";
import { DAY, HOUR, formatElapsedLong } from "@/lib/time";

const t: TFn = (key, params) => en[key].replace(/\{(\w+)\}/g, (_, n) => String(params?.[n] ?? `{${n}}`));
const bath = (over: Partial<Bath> = {}): Bath => ({ id: "B1", babyId: "K", at: 0, tz: "UTC", type: "tub", createdAt: 1, updatedAt: 1, ...over });

describe("bath logic", () => {
  it("suggests a sponge bath until the cord has had time to fall off, then the last type used", () => {
    expect(defaultBathType(3)).toBe("sponge");
    expect(defaultBathType(10, "tub")).toBe("sponge");
    expect(defaultBathType(20)).toBe("tub");
    expect(defaultBathType(20, "shower")).toBe("shower");
    // A family default always wins, even for a newborn.
    expect(defaultBathType(3, "shower", "tub")).toBe("tub");
    expect(defaultBathType(30, "shower", "")).toBe("shower");
  });

  it("summarises baths for the pediatrician report", () => {
    const r = bathReport(
      [
        bath({ hairWashed: true, products: ["soap", "lotion"], skin: ["dry"], at: 100 }),
        bath({ id: "B2", products: ["lotion"], at: 200 }),
        bath({ id: "B3", skin: ["rash", "cradleCap"], at: 300 }),
      ],
      14,
    );
    expect(r).toMatchObject({ count: 3, perWeek: 1.5, hairWashed: 1 });
    expect(r.products).toEqual([
      { product: "soap", n: 1 },
      { product: "lotion", n: 2 },
    ]);
    expect(r.skinNotes.map((b) => b.id)).toEqual(["B3", "B1"]);
    expect(bathReport([], 7)).toMatchObject({ count: 0, perWeek: 0, products: [], skinNotes: [] });
  });

  it("counts baths per day for the last week, ignoring future entries", () => {
    const now = Date.UTC(2026, 11, 14, 20);
    const week = bathWeek(
      [bath({ at: now - HOUR }), bath({ id: "B2", at: now - 2 * DAY }), bath({ id: "B3", at: now - 8 * DAY }), bath({ id: "B4", at: now + DAY })],
      { tz: "UTC", dayStartHour: 0, now },
    );
    expect(week.days).toHaveLength(7);
    expect(week.days.map((d) => d.count)).toEqual([0, 0, 0, 0, 1, 0, 1]);
    expect(week.total).toBe(2);
  });

  it("describes a bath in the words the user sees", () => {
    const b = bath({ type: "sponge", hairWashed: true, durationMin: 10, products: ["soap", "lotion"], skin: ["cradleCap"], mood: "happy" });
    expect(bathDetails(b, t)).toBe("Sponge bath · hair washed · 10 min");
    expect(bathExtras(b, t)).toBe("Soap · Lotion or cream · Cradle cap · Loved it");
    expect(bathDetails(bath(), t)).toBe("Tub");
  });

  it("shows days once a bath was more than a day ago", () => {
    expect(formatElapsedLong(5 * HOUR + 3 * 60_000)).toBe("5h 03m");
    expect(formatElapsedLong(2 * DAY + 3 * HOUR)).toBe("2d 3h");
    expect(formatElapsedLong(DAY)).toBe("1d");
  });

  it("adds a bath line to the shared day summary", () => {
    const base = { babyName: "Ada", dayLabel: "Today", feedings: [], diapers: [], medications: [], sleep: { totalSec: 0, count: 0 }, unit: "oz" as const, locale: "en-US", t };
    expect(buildDaySummary({ ...base, baths: [bath({ at: Date.UTC(2026, 0, 1, 19), hairWashed: true })] })).toContain("Bath at");
    expect(buildDaySummary({ ...base, baths: [bath(), bath({ id: "B2" })] })).toContain("Baths: 2");
  });

  it("allows up to three Home trackers, including the bath", () => {
    expect(normalizeTrackers(["bath", "feed", "diaper", "nap"])).toEqual(["feed", "diaper", "nap"]);
    expect(toggleTracker(["feed", "diaper", "nap"], "bath", true)).toEqual(["feed", "diaper", "nap"]);
    expect(toggleTracker(["feed", "nap"], "bath", true)).toEqual(["feed", "nap", "bath"]);
  });

  it("validates bath rows", () => {
    expect(bathSchema.safeParse(bath({ products: ["soap"], skin: ["dry"], mood: "calm", durationMin: 15 })).success).toBe(true);
    expect(bathSchema.safeParse({ ...bath(), type: "pool" }).success).toBe(false);
    expect(bathSchema.safeParse({ ...bath(), products: ["glitter"] }).success).toBe(false);
    expect(bathSchema.safeParse({ ...bath(), durationMin: 500 }).success).toBe(false);
  });
});

describe("bath storage", () => {
  it("is synced, backed up, exported to CSV and removed with the baby", async () => {
    expect(SYNC_TABLES).toContain("baths");
    const baby = await addBaby({ name: "Ada", birthDate: "2026-01-01" });
    const [row] = await addBaths([baby.id], { at: Date.UTC(2026, 5, 1, 19), type: "tub", hairWashed: true, products: ["soap", "shampoo"], skin: ["dry"], mood: "calm", note: "=sum(1)" });

    const backup = await buildBackup();
    expect(backup.data.baths).toHaveLength(1);

    const csv = await buildCsv("baths");
    expect(csv.split("\n")[0]).toContain("bath_type");
    expect(detectCsvKind(csv.split("\n")[0].split(","))).toBe("baths");
    await db.baths.clear();
    const res = await importCsvText(csv, baby.id);
    expect(res).toMatchObject({ kind: "baths", added: 1, invalid: 0 });
    expect(await db.baths.get(row.id)).toMatchObject({ type: "tub", hairWashed: true, products: ["soap", "shampoo"], skin: ["dry"], mood: "calm", note: "=sum(1)" });

    await db.baths.clear();
    await importBackupText(JSON.stringify(backup), "merge", false);
    expect(await db.baths.count()).toBe(1);

    await softDelete("baths", [row.id]);
    expect((await db.baths.get(row.id))?.deletedAt).toBeDefined();

    await deleteBabyForever(baby.id);
    expect(await db.baths.count()).toBe(0);
  });

  it("older backups without baths still import", async () => {
    const baby = await addBaby({ name: "Bo", birthDate: "2026-01-01" });
    const backup = await buildBackup();
    const old = { ...backup, schemaVersion: 3, data: { ...backup.data } as Record<string, unknown> };
    delete old.data.baths;
    await importBackupText(JSON.stringify(old), "merge", false);
    expect(await db.babies.get(baby.id)).toBeDefined();
  });
});
