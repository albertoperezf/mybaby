import Dexie from "dexie";
import { describe, expect, it } from "vitest";
import { AppDB } from "@/db/schema";

describe("database upgrade", () => {
  it("opens a v3 database with the current schema and keeps every row", async () => {
    const name = `migration-${Date.now()}`;
    const old = new Dexie(name);
    old.version(1).stores({
      babies: "id, archivedAt",
      feedings: "id, babyId, [babyId+at], updatedAt",
      diapers: "id, babyId, [babyId+at], updatedAt",
      measurements: "id, babyId, [babyId+measuredOn], updatedAt",
      sleeps: "id, babyId, [babyId+startedAt], updatedAt",
      medications: "id, babyId, [babyId+at], updatedAt",
      vaccines: "id, babyId, [babyId+dueOn], updatedAt",
      reminders: "id, babyId, nextFireAt, enabled",
      settings: "key",
    });
    old.version(2).stores({ visits: "id, babyId, [babyId+visitedOn], updatedAt" });
    old.version(3).stores({ milestones: "id, babyId, [babyId+code], updatedAt" });
    await old.table("babies").add({ id: "B1", name: "Ada", birthDate: "2026-01-01", color: "#fff", createdAt: 1, updatedAt: 1 });
    await old.table("feedings").add({ id: "F1", babyId: "B1", kind: "bottle", at: 5, tz: "UTC", amountMl: 90, createdAt: 1, updatedAt: 1 });
    await old.table("settings").put({ key: "locale", value: "es" });
    old.close();

    const db = new AppDB(name);
    expect((await db.babies.get("B1"))?.name).toBe("Ada");
    expect((await db.feedings.where("[babyId+at]").between(["B1", 0], ["B1", 10]).toArray()).length).toBe(1);
    expect((await db.settings.get("locale"))?.value).toBe("es");
    // New tables are usable straight away.
    await db.shares.put({ babyId: "B1", secret: "s", cursor: 0, state: "ok", createdAt: 1 });
    expect(await db.shares.count()).toBe(1);
    await db.baths.put({ id: "BA1", babyId: "B1", at: 5, tz: "UTC", type: "tub", createdAt: 1, updatedAt: 1 });
    expect(await db.baths.where("[babyId+at]").between(["B1", 0], ["B1", 10]).count()).toBe(1);
    db.close();
  });
});
