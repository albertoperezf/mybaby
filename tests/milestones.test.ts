import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/schema";
import { addBaby } from "@/db/repo";
import { getSetting, setSetting } from "@/db/settings";
import { backupJson, buildCsv } from "@/features/backup/export";
import { importBackupText, importCsvText } from "@/features/backup/import";
import { MILESTONES, MILESTONE_STAGES } from "@/features/milestones/data";
import { groupByCategory, indexMilestones, milestonesForStage, recommendedStage, stageProgress } from "@/features/milestones/logic";
import { saveMilestoneDetails, toggleMilestone } from "@/features/milestones/repo";

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("CDC developmental milestones data & logic", () => {
  it("has unique codes and bilingual copy for all stages", () => {
    const codes = new Set<string>();
    for (const m of MILESTONES) {
      expect(codes.has(m.code)).toBe(false);
      codes.add(m.code);
      expect(m.en.length).toBeGreaterThan(3);
      expect(m.es.length).toBeGreaterThan(3);
    }
    for (const s of MILESTONE_STAGES) {
      expect(milestonesForStage(s).length).toBeGreaterThanOrEqual(8);
    }
  });

  it("picks the right age stage and groups by category", () => {
    expect(recommendedStage(1.2)).toBe(2);
    expect(recommendedStage(3.8)).toBe(4);
    expect(recommendedStage(6.2)).toBe(6);
    expect(recommendedStage(30)).toBe(24);
    const grouped = groupByCategory(milestonesForStage(4));
    expect(grouped.size).toBe(4);
  });
});

describe("milestones repo, blood type, breast/pump pref & backup round-trip", () => {
  it("toggles milestones, saves notes, round-trips CSV & JSON v3 (and imports v2)", async () => {
    const baby = await addBaby({ name: "Ada", birthDate: "2026-05-01", bloodType: "O+" });
    expect((await db.babies.get(baby.id))?.bloodType).toBe("O+");

    await setSetting("showBreastPump", false);
    await setSetting("showTimers", false);
    await setSetting("defaultMilk", "formula");
    await setSetting("defaultBathType", "tub");
    await setSetting("showToday", false);

    const t1 = await toggleMilestone(baby.id, "m4-soc-1", "2026-09-01");
    expect(t1.achieved).toBe(true);
    await saveMilestoneDetails(baby.id, "m4-soc-1", { achievedOn: "2026-09-02", note: "Big morning smile" });

    const rows = await db.milestones.toArray();
    const prog = stageProgress(4, indexMilestones(rows));
    expect(prog.achieved).toBe(1);

    // CSV round-trip
    const csv = await buildCsv("milestones");
    expect(csv).toContain("m4-soc-1");
    expect(csv).toContain("Big morning smile");

    await db.milestones.clear();
    const csvRes = await importCsvText(csv, baby.id);
    expect(csvRes).toMatchObject({ kind: "milestones", added: 1, invalid: 0 });
    expect((await db.milestones.toArray())[0]).toMatchObject({ code: "m4-soc-1", achievedOn: "2026-09-02", note: "Big morning smile" });

    // JSON v3 round-trip preserves bloodType, milestones, and showBreastPump
    const json = await backupJson();
    await db.delete();
    await db.open();
    await importBackupText(json, "replace", true);
    expect((await db.babies.get(baby.id))?.bloodType).toBe("O+");
    expect(await db.milestones.count()).toBe(1);
    expect(await getSetting("showBreastPump")).toBe(false);
    expect(await getSetting("showTimers")).toBe(false);
    expect(await getSetting("defaultMilk")).toBe("formula");
    expect(await getSetting("defaultBathType")).toBe("tub");
    expect(await getSetting("showToday")).toBe(false);

    // Backward-compatible v2 backup without milestones imports cleanly
    const v2 = JSON.parse(json);
    v2.schemaVersion = 2;
    delete v2.data.milestones;
    await importBackupText(JSON.stringify(v2), "merge", false);
    expect(await db.milestones.count()).toBe(1);

    // Toggle off clears achievedOn
    const t2 = await toggleMilestone(baby.id, "m4-soc-1", "2026-09-02");
    expect(t2.achieved).toBe(false);
  });
});
