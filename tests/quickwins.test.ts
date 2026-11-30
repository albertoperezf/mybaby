import { describe, expect, it } from "vitest";
import { db } from "@/db/schema";
import type { Diaper, Feeding, Sleep } from "@/db/types";
import { isMilkFeeding } from "@/db/types";
import { diaperSchema, feedingSchema } from "@/db/zod";
import { buildCsv } from "@/features/backup/export";
import { importCsvText } from "@/features/backup/import";
import { averageIntervalMin, sleepSecondsByDay, summarizeDays } from "@/features/feeding/stats";
import { suggestedBreastSide } from "@/features/feeding/sides";
import { allergenStatuses, allergensIn, foodKey, foodSuggestions, summarizeFoods } from "@/features/foods/logic";
import { daysToReach, localDateStart, matchesFilter, matchesQuery } from "@/features/log/filter";
import { buildDaySummary } from "@/features/summary/day-summary";
import { en } from "@/i18n/messages/en";
import type { TFn } from "@/i18n";
import { MIN } from "@/lib/time";

const t: TFn = (key, params) => en[key].replace(/\{(\w+)\}/g, (_, n) => String(params?.[n] ?? `{${n}}`));

const H = 3_600_000;
const feeding = (id: string, over: Partial<Feeding> = {}): Feeding => ({ id, babyId: "B", kind: "bottle", at: 1_000_000, tz: "UTC", createdAt: 1, updatedAt: 1, ...over });
const diaper = (id: string, over: Partial<Diaper> = {}): Diaper => ({ id, babyId: "B", at: 1_000_000, tz: "UTC", type: "wet", createdAt: 1, updatedAt: 1, ...over });

describe("solid foods and allergens", () => {
  it("finds allergens by whole word or long prefix, ignoring case and accents", () => {
    expect(allergensIn("Peanut butter on bread")).toEqual(["peanut", "wheat"]);
    expect(allergensIn("Peanut butter")).toContain("peanut");
    expect(allergensIn("PEANUTS")).toContain("peanut");
    expect(allergensIn("Salmón")).toContain("fish");
    expect(allergensIn("Scrambled eggs")).toContain("egg");
    expect(allergensIn("Pancake")).not.toContain("wheat"); // "pan" only matches as a whole word
    expect(allergensIn("Rice cereal")).toEqual([]);
    expect(allergensIn("Banana")).toEqual([]);
  });

  it("reports when each allergen was first eaten and the worst reaction", () => {
    const solids = [
      feeding("a", { kind: "solid", food: "Egg", at: 5000, reaction: "none" }),
      feeding("b", { kind: "solid", food: "Egg yolk", at: 3000, reaction: "mild" }),
      feeding("c", { kind: "solid", food: "Banana", at: 4000 }),
    ];
    const egg = allergenStatuses(solids).find((s) => s.allergen.id === "egg")!;
    expect(egg).toMatchObject({ firstAt: 3000, times: 2, worst: "mild" });
    expect(allergenStatuses(solids).find((s) => s.allergen.id === "peanut")).toMatchObject({ firstAt: undefined, times: 0 });
  });

  it("groups foods case- and accent-insensitively, newest first, and suggests recent foods first", () => {
    const solids = [
      feeding("a", { kind: "solid", food: "banana", at: 1000 }),
      feeding("b", { kind: "solid", food: "Plátano", at: 2000, reaction: "concerning" }),
      feeding("c", { kind: "solid", food: "Banana ", at: 3000 }),
    ];
    const foods = summarizeFoods(solids);
    expect(foods.map((f) => [f.name, f.times, f.worst])).toEqual([
      ["Banana", 2, undefined],
      ["Plátano", 1, "concerning"],
    ]);
    expect(foodKey("  Crème  Brûlée!")).toBe("creme brulee");
    const suggestions = foodSuggestions(solids, "en");
    expect(suggestions.slice(0, 2)).toEqual(["Banana", "Plátano"]);
    expect(suggestions.filter((s) => foodKey(s) === "banana")).toHaveLength(1);
  });

  it("does not count solids or pumping as milk feedings in stats", () => {
    expect(isMilkFeeding({ kind: "solid" })).toBe(false);
    expect(isMilkFeeding({ kind: "pump" })).toBe(false);
    expect(isMilkFeeding({ kind: "bottle" })).toBe(true);
    expect(isMilkFeeding({ kind: "breast" })).toBe(true);

    const now = Date.UTC(2026, 5, 10, 12);
    const feeds = [
      feeding("a", { at: now - 4 * H, amountMl: 100 }),
      feeding("b", { at: now - 3 * H, kind: "solid", food: "Pear" }),
      feeding("c", { at: now - 2 * H, amountMl: 100 }),
    ];
    const [today] = summarizeDays(feeds, [], { days: 1, tz: "UTC", dayStartHour: 0, now }).slice(-1);
    expect(today).toMatchObject({ feedings: 2, ml: 200 });
    expect(averageIntervalMin(feeds)).toBe(120);
  });

  it("keeps the new fields through the schemas and CSV round trip", async () => {
    expect(feedingSchema.safeParse({ ...feeding("x", { kind: "solid", food: "Peanut", firstTime: true, reaction: "mild" }) }).success).toBe(true);
    expect(feedingSchema.safeParse({ ...feeding("x"), reaction: "bad" }).success).toBe(false);
    expect(diaperSchema.safeParse({ ...diaper("y", { type: "dirty", color: "green", consistency: "runny", rash: true }) }).success).toBe(true);
    expect(diaperSchema.safeParse({ ...diaper("y"), color: "pink" }).success).toBe(false);

    await db.babies.add({ id: "B", name: "Ada", birthDate: "2026-01-01", color: "#fff", createdAt: 1, updatedAt: 1 });
    await db.feedings.add(feeding("F1", { kind: "solid", food: "=Peanut, butter", firstTime: true, reaction: "mild", note: "fine" }));
    await db.diapers.add(diaper("D1", { type: "dirty", color: "green", consistency: "runny", rash: true }));
    const feedCsv = await buildCsv("feedings");
    const diaperCsv = await buildCsv("diapers");
    expect(feedCsv).toContain("food,first_time,reaction");
    await db.feedings.clear();
    await db.diapers.clear();

    expect((await importCsvText(feedCsv, "B")).added).toBe(1);
    expect((await importCsvText(diaperCsv, "B")).added).toBe(1);
    expect(await db.feedings.get("F1")).toMatchObject({ kind: "solid", food: "=Peanut, butter", firstTime: true, reaction: "mild" });
    expect(await db.diapers.get("D1")).toMatchObject({ color: "green", consistency: "runny", rash: true });
  });
});

describe("breast side hint", () => {
  it("suggests the other side, and nothing when both or unknown", () => {
    expect(suggestedBreastSide("left")).toBe("right");
    expect(suggestedBreastSide("right")).toBe("left");
    expect(suggestedBreastSide("both")).toBeNull();
    expect(suggestedBreastSide(null)).toBeNull();
    expect(suggestedBreastSide(undefined)).toBeNull();
  });
});

describe("log search, filter and date jump", () => {
  it("matches every typed word, ignoring case and accents", () => {
    expect(matchesQuery("Solids · Plátano · first time", "platano")).toBe(true);
    expect(matchesQuery("Dirty green runny", "GREEN dirty")).toBe(true);
    expect(matchesQuery("Dirty green runny", "green wet")).toBe(false);
    expect(matchesQuery("anything", "   ")).toBe(true);
    expect(matchesFilter("diaper", "all")).toBe(true);
    expect(matchesFilter("diaper", "feed")).toBe(false);
  });

  it("works out how much history a date needs, within limits", () => {
    const now = new Date(2026, 5, 30, 12).getTime();
    expect(localDateStart("2026-06-20")).toBe(new Date(2026, 5, 20).getTime());
    expect(localDateStart("not a date")).toBeUndefined();
    expect(daysToReach("2026-06-29", now, 14)).toBe(14);
    expect(daysToReach("2026-05-01", now, 14)).toBeGreaterThanOrEqual(61);
    expect(daysToReach("2000-01-01", now, 14)).toBe(3650);
    expect(daysToReach("garbage", now, 14)).toBe(14);
  });
});

describe("sleep per day", () => {
  it("splits a sleep that crosses midnight across both days", () => {
    const d1 = Date.UTC(2026, 5, 10);
    const d2 = d1 + 24 * H;
    const days = [
      { key: "a", start: d1, ml: 0, feedings: 0, diapers: 0 },
      { key: "b", start: d2, ml: 0, feedings: 0, diapers: 0 },
    ];
    const sleep: Sleep = { id: "s", babyId: "B", startedAt: d2 - 2 * H, endedAt: d2 + H, tz: "UTC", createdAt: 1, updatedAt: 1 };
    expect(sleepSecondsByDay([sleep], days, { tz: "UTC", now: d2 + 12 * H })).toEqual([2 * 3600, 3600]);
  });
});

describe("daily summary text", () => {
  it("recaps feeds, solids, diapers, sleep and medications, and says so when empty", () => {
    const at = Date.UTC(2026, 5, 10, 9);
    const text = buildDaySummary({
      babyName: "Ada",
      dayLabel: "Today",
      feedings: [
        feeding("a", { at, amountMl: 120 }),
        feeding("b", { at: at + 2 * H, amountMl: 90 }),
        feeding("c", { at: at + 3 * H, kind: "solid", food: "Banana", firstTime: true, reaction: "mild" }),
      ],
      diapers: [diaper("d1", { at }), diaper("d2", { at: at + H, type: "dirty", rash: true })],
      medications: [{ id: "m", babyId: "B", name: "Vitamin D", dose: 1, unit: "drops", at, tz: "UTC", createdAt: 1, updatedAt: 1 }],
      sleep: { totalSec: 3 * 3600 + 20 * 60, count: 2 },
      unit: "ml",
      locale: "en",
      t,
    });
    expect(text).toContain("Ada · Today");
    expect(text).toContain("Milk feeds: 2 · 210 ml");
    expect(text).toMatch(/Solids: Banana \(first time\) \[mild\]/);
    expect(text).toContain("Diapers: 2 (1 wet, 1 dirty)");
    expect(text).toContain("Diaper rash noted");
    expect(text).toMatch(/Sleep: .*\(2×\)/);
    expect(text).toContain("Vitamin D");
    expect(text.endsWith("Logged with MyBabyLog")).toBe(true);

    const empty = buildDaySummary({ babyName: "Ada", dayLabel: "Today", feedings: [], diapers: [], medications: [], sleep: { totalSec: 0, count: 0 }, unit: "ml", locale: "en", t });
    expect(empty).toContain("Nothing logged yet today.");
    expect(MIN).toBe(60_000);
  });
});
