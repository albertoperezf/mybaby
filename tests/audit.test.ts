import { describe, expect, it } from "vitest";
import { db } from "@/db/schema";
import type { Feeding, Reminder, Sleep } from "@/db/types";
import { measurementSchema, reminderSchema, visitSchema } from "@/db/zod";
import { csvToObjects, toCsv } from "@/features/backup/csv";
import { mergeData } from "@/features/backup/import";
import { mergedSleepSpans, sleepSecondsByDay, summarizeSleepToday } from "@/features/feeding/stats";
import { reapplyQuietHours } from "@/features/reminders/actions";
import { forActiveBaby } from "@/features/reminders/schedule";
import { buildDoses, doseStatus, earliestOn, indexByCode } from "@/features/vaccines/logic";
import { plannedVisits } from "@/features/vaccines/reminders";
import { US_SCHEDULE } from "@/features/vaccines/schedule-data";
import { vitaminDWeek } from "@/features/vitamind/logic";
import { guardAppRequest } from "@/server/push";

const H = 3_600_000;
const sleep = (id: string, startedAt: number, endedAt?: number): Sleep => ({ id, babyId: "B", startedAt, endedAt, tz: "UTC", createdAt: 1, updatedAt: 1 });

describe("sleep totals with overlapping entries", () => {
  it("counts overlapping time once", () => {
    const day = Date.UTC(2026, 5, 10);
    const sleeps = [sleep("a", day + 9 * H, day + 11 * H), sleep("b", day + 10 * H, day + 12 * H), sleep("c", day + 14 * H, day + 15 * H)];
    expect(mergedSleepSpans(sleeps, day + 20 * H)).toEqual([
      [day + 9 * H, day + 12 * H],
      [day + 14 * H, day + 15 * H],
    ]);
    expect(summarizeSleepToday(sleeps, day, day + 20 * H)).toEqual({ totalSec: 4 * 3600, count: 3 });
    const days = [{ key: "d", start: day, ml: 0, feedings: 0, diapers: 0 }];
    expect(sleepSecondsByDay(sleeps, days, { tz: "UTC", now: day + 20 * H })).toEqual([4 * 3600]);
  });

  it("ends a running sleep at now and ignores reversed entries", () => {
    const day = Date.UTC(2026, 5, 10);
    expect(summarizeSleepToday([sleep("a", day + H), sleep("bad", day + 5 * H, day + 4 * H)], day, day + 3 * H).totalSec).toBe(2 * 3600);
  });
});

describe("vaccines", () => {
  const BIRTH = "2026-01-15";
  const make = (over: Partial<import("@/db/types").Vaccine>) => ({ id: over.code ?? "x", babyId: "b", code: "x", name: "", createdAt: 0, updatedAt: 0, ...over });
  const doses = buildDoses(US_SCHEDULE, BIRTH).map((d, i) => make({ ...d, id: `id${i}` }));

  it("keeps a dose pushed past its window by a late previous dose as due (catch-up), not missed", () => {
    const late = indexByCode(doses.map((d) => (d.code === "dtap-1" ? { ...d, givenOn: "2026-12-01" } : d)));
    const dtap2 = late.get("dtap-2")!;
    const earliest = earliestOn(dtap2, late)!;
    expect(dtap2.windowTo && earliest > dtap2.windowTo).toBe(true);
    expect(doseStatus(dtap2, late, earliest)).toBe("due");
    // Without that push, a dose whose window passed is still "past".
    expect(doseStatus(doses.find((d) => d.code === "dtap-1")!, indexByCode(doses), "2030-01-01")).toBe("past");
  });

  it("schedules visit reminders at 9 AM local time even across a DST change", () => {
    const original = process.env.TZ;
    process.env.TZ = "America/New_York";
    try {
      // US clocks spring forward on 2026-03-08; a dose due 2026-03-12 is reminded 7 calendar days earlier, on 2026-03-05.
      const due = [make({ code: "custom-1", scheduleId: "custom", dueOn: "2026-03-12" })];
      const [visit] = plannedVisits("b", due, "2026-02-01", new Date(2026, 1, 1, 8).getTime());
      const at = new Date(visit.at);
      expect([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours()]).toEqual([2026, 2, 5, 9]);

      // Past 9 AM on the day DST starts: the next reminder is 9 AM the following day, not 10 AM.
      const [soon] = plannedVisits("b", [make({ code: "custom-2", scheduleId: "custom", dueOn: "2026-03-10" })], "2026-03-08", new Date(2026, 2, 8, 12).getTime());
      const next = new Date(soon.at);
      expect([next.getMonth(), next.getDate(), next.getHours()]).toEqual([2, 9, 9]);
    } finally {
      process.env.TZ = original;
    }
  });
});

describe("validation of imported data", () => {
  const base = { id: "m1", babyId: "b", createdAt: 1, updatedAt: 1, source: "home" as const };

  it("rejects impossible calendar dates and clock times", () => {
    expect(measurementSchema.safeParse({ ...base, measuredOn: "2026-02-28", weightG: 4000 }).success).toBe(true);
    expect(measurementSchema.safeParse({ ...base, measuredOn: "2026-02-31", weightG: 4000 }).success).toBe(false);
    expect(visitSchema.safeParse({ ...base, visitedOn: "2026-13-01", reason: "x" }).success).toBe(false);
    const reminder = { id: "r", kind: "custom", title: "x", enabled: true, respectQuietHours: false, createdAt: 1, updatedAt: 1 };
    expect(reminderSchema.safeParse({ ...reminder, schedule: { type: "daily", times: ["23:59"] } }).success).toBe(true);
    expect(reminderSchema.safeParse({ ...reminder, schedule: { type: "daily", times: ["99:99"] } }).success).toBe(false);
    expect(reminderSchema.safeParse({ ...reminder, schedule: { type: "daily", times: ["24:00"] } }).success).toBe(false);
  });

  it("guards every text cell against spreadsheet formulas and restores it on import", () => {
    const csv = toCsv(["id", "amount", "note"], [{ id: '=HYPERLINK("x")', amount: -5, note: "+1 bottle" }]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain(",-5,");
    expect(csv).toContain("'+1 bottle");
    expect(csvToObjects(csv)[0]).toEqual({ id: '=HYPERLINK("x")', amount: "-5", note: "+1 bottle" });
  });

  it("clamps far-future timestamps on import so they can't win every later edit", async () => {
    const now = Date.now();
    await db.babies.put({ id: "FB", name: "Fu", birthDate: "2026-01-01", color: "#fff", createdAt: 1, updatedAt: 1 });
    const future: Feeding = { id: "FF", babyId: "FB", kind: "bottle", at: now - H, tz: "UTC", amountMl: 90, createdAt: 1, updatedAt: now + 365 * 24 * H };
    const empty = { babies: [], feedings: [future], diapers: [], measurements: [], sleeps: [], medications: [], vaccines: [], visits: [], milestones: [], reminders: [] };
    await mergeData(empty as never, "merge");
    expect((await db.feedings.get("FF"))!.updatedAt).toBeLessThanOrEqual(Date.now());
  });

  it("re-syncs shared babies from scratch after a replace import", async () => {
    await db.shares.put({ babyId: "FB", secret: "s", cursor: 42, state: "ok", createdAt: 1 });
    await db.syncKnown.put({ key: "feedings:FF", babyId: "FB", updatedAt: 5 });
    const empty = { babies: [], feedings: [], diapers: [], measurements: [], sleeps: [], medications: [], vaccines: [], visits: [], milestones: [], reminders: [] };
    await mergeData(empty as never, "replace");
    expect(await db.syncKnown.count()).toBe(0);
    expect((await db.shares.get("FB"))!.cursor).toBe(0);
  });
});

describe("reminders", () => {
  it("stay quiet for archived or deleted babies, but general reminders always count", () => {
    const r = (babyId?: string) => ({ babyId }) as Reminder;
    const active = new Set(["A"]);
    expect(forActiveBaby(r("A"), active)).toBe(true);
    expect(forActiveBaby(r("ARCHIVED"), active)).toBe(false);
    expect(forActiveBaby(r(undefined), active)).toBe(true);
  });

  it("move a pending alert out of newly set quiet hours", async () => {
    await db.reminders.clear();
    const fire = new Date();
    fire.setDate(fire.getDate() + 1);
    fire.setHours(10, 30, 0, 0);
    await db.reminders.add({
      id: "QR",
      kind: "custom",
      title: "Drops",
      schedule: { type: "daily", times: ["10:30"] },
      enabled: true,
      respectQuietHours: true,
      nextFireAt: fire.getTime(),
      createdAt: 1,
      updatedAt: 1,
    });
    await db.settings.put({ key: "quietHours", value: { enabled: true, start: "10:00", end: "11:00" } });
    await reapplyQuietHours();
    const moved = new Date((await db.reminders.get("QR"))!.nextFireAt!);
    expect([moved.getHours(), moved.getMinutes()]).toEqual([11, 0]);
  });
});

describe("Vitamin D week", () => {
  it("does not count a dose logged for later today as given", () => {
    const now = Date.UTC(2026, 5, 10, 10);
    const med = (at: number) => ({ id: String(at), babyId: "B", name: "Vitamin D", dose: 400, unit: "IU", at, tz: "UTC", createdAt: 1, updatedAt: 1 });
    expect(vitaminDWeek([med(now + 6 * H)], { tz: "UTC", dayStartHour: 0, now }).todayMed).toBeNull();
    expect(vitaminDWeek([med(now - H)], { tz: "UTC", dayStartHour: 0, now }).todayMed).not.toBeNull();
  });
});

describe("app-only API endpoints", () => {
  const req = (headers: Record<string, string>) => new Request("https://app.example/api/x", { method: "POST", headers, body: "{}" });

  it("accept same-origin JSON and reject other sites, other content types and huge bodies", () => {
    expect(guardAppRequest(req({ "content-type": "application/json", origin: "https://app.example", host: "app.example" }), 1000)).toBeNull();
    expect(guardAppRequest(req({ "content-type": "application/json" }), 1000)).toBeNull();
    expect(guardAppRequest(req({ "content-type": "application/json", origin: "https://evil.example", host: "app.example" }), 1000)?.status).toBe(403);
    expect(guardAppRequest(req({ "content-type": "text/plain" }), 1000)?.status).toBe(415);
    expect(guardAppRequest(req({ "content-type": "application/json", "content-length": "5000" }), 1000)?.status).toBe(413);
  });
});
