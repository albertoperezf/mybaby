import { describe, expect, it } from "vitest";
import { AppDB } from "@/db/schema";
import type { Baby, Diaper, Feeding } from "@/db/types";
import { SyncHttpError, type Transport } from "@/features/sync/api";
import { decryptPayload, deriveKeys, encryptPayload, isValidSecret, newSecret, rowKey, secretFromInvite } from "@/features/sync/crypto";
import { createSyncEngine } from "@/features/sync/engine";
import { hashToken, MemorySyncStore } from "@/server/sync-store";

let n = 0;
const baby = (over: Partial<Baby> = {}): Baby => ({ id: "BABY1", name: "Ada", birthDate: "2026-01-01", color: "#e07a5f", createdAt: 1, updatedAt: 1, ...over });
const feeding = (id: string, over: Partial<Feeding> = {}): Feeding => ({
  id,
  babyId: "BABY1",
  kind: "bottle",
  at: 1000,
  tz: "UTC",
  amountMl: 90,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});
const diaper = (id: string, over: Partial<Diaper> = {}): Diaper => ({ id, babyId: "BABY1", at: 2000, tz: "UTC", type: "wet", createdAt: 1, updatedAt: 1, ...over });

function memoryTransport(store: MemorySyncStore, counters = { pushes: 0 }, pageSize = 2): Transport & { counters: { pushes: number } } {
  const auth = async (keys: { room: string; token: string }) => {
    const verdict = await store.check(keys.room, hashToken(keys.token));
    if (verdict === "missing") throw new SyncHttpError(404);
    if (verdict === "denied") throw new SyncHttpError(403);
  };
  return {
    counters,
    enabled: async () => true,
    createRoom: async (keys) => void (await store.create(keys.room, hashToken(keys.token))),
    push: async (keys, items) => {
      await auth(keys);
      counters.pushes += items.length;
      await store.push(keys.room, items);
    },
    pull: async (keys, since) => {
      await auth(keys);
      return store.pull(keys.room, since, pageSize); // tiny pages by default exercise pagination
    },
    deleteRoom: async (keys) => {
      await auth(keys);
      await store.remove(keys.room);
    },
  };
}

function pair(pageSize = 2) {
  const store = new MemorySyncStore();
  const id = ++n;
  const dbA = new AppDB(`sync-a-${id}`);
  const dbB = new AppDB(`sync-b-${id}`);
  const ta = memoryTransport(store, { pushes: 0 }, pageSize);
  const tb = memoryTransport(store, { pushes: 0 }, pageSize);
  const a = createSyncEngine({ db: dbA, transport: ta, deviceId: async () => "A" });
  const b = createSyncEngine({ db: dbB, transport: tb, deviceId: async () => "B" });
  return { store, dbA, dbB, a, b, ta, tb };
}

describe("sync crypto", () => {
  it("extracts the secret from a pasted invite link, fragment or bare secret", () => {
    const s = newSecret();
    expect(secretFromInvite(`https://example.com/join#s=${s}`)).toBe(s);
    expect(secretFromInvite(`  https://example.com/join#s=${s}\n`)).toBe(s);
    expect(secretFromInvite(`#s=${s}`)).toBe(s);
    expect(secretFromInvite(s)).toBe(s);
    expect(secretFromInvite("https://example.com/join#s=short")).toBeNull();
    expect(secretFromInvite(`https://example.com/join#s=${s}extra`)).toBeNull();
    expect(secretFromInvite("hello")).toBeNull();
  });

  it("round-trips, binds ciphertext to its row key, and rejects other secrets", async () => {
    const keys = await deriveKeys(newSecret());
    const k = await rowKey(keys, "feedings", "X");
    const { iv, ct } = await encryptPayload(keys, k, { hello: "world" });
    expect(await decryptPayload(keys, k, iv, ct)).toEqual({ hello: "world" });
    await expect(decryptPayload(keys, await rowKey(keys, "feedings", "Y"), iv, ct)).rejects.toThrow();
    await expect(decryptPayload(await deriveKeys(newSecret()), k, iv, ct)).rejects.toThrow();
  });

  it("derives stable, distinct room id and token from the secret", async () => {
    const secret = newSecret();
    expect(isValidSecret(secret)).toBe(true);
    const one = await deriveKeys(secret);
    const two = await deriveKeys(secret);
    expect(one.room).toBe(two.room);
    expect(one.token).toBe(two.token);
    expect(one.room).not.toBe(one.token);
    expect(one.room).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(one.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});

describe("relay store", () => {
  it("keeps only the latest version per row key, paginates, and checks the token", async () => {
    const store = new MemorySyncStore();
    expect(await store.create("room", hashToken("t"))).toBe("created");
    expect(await store.create("room", hashToken("t"))).toBe("exists");
    expect(await store.create("room", hashToken("other"))).toBe("conflict");
    expect(await store.check("room", hashToken("other"))).toBe("denied");
    expect(await store.check("nope", hashToken("t"))).toBe("missing");

    const item = (k: string, ct: string) => ({ k, d: "A", iv: "iv", ct });
    await store.push("room", [item("k1", "v1"), item("k2", "v1")]);
    await store.push("room", [item("k1", "v2")]);
    const first = await store.pull("room", 0, 1);
    expect(first.more).toBe(true);
    const rest = await store.pull("room", first.cursor, 10);
    const all = [...first.items, ...rest.items];
    expect(all.map((i) => `${i.k}:${i.ct}`)).toEqual(["k2:v1", "k1:v2"]);
    expect(rest.more).toBe(false);
  });
});

describe("two-device sync", () => {
  it("shares a baby with its history, then keeps both devices in step in both directions", async () => {
    const { dbA, dbB, a, b } = pair();
    await dbA.babies.add(baby());
    await dbA.feedings.bulkAdd([feeding("F1"), feeding("F2", { at: 1100 })]);

    const secret = await a.startSharing("BABY1");
    expect(await b.previewInvite(secret)).toEqual({ babyId: "BABY1", name: "Ada" });
    expect(await b.joinShare(secret, "BABY1")).toBe(true);
    expect(await dbB.babies.count()).toBe(1);
    expect(await dbB.feedings.count()).toBe(2);
    expect((await dbB.settings.get("activeBabyId"))?.value).toBe("BABY1");
    expect(await b.joinShare(secret, "BABY1")).toBe(false);

    await dbB.diapers.add(diaper("D1"));
    await b.syncNow();
    await a.syncNow();
    expect(await dbA.diapers.get("D1")).toMatchObject({ type: "wet" });

    await dbA.feedings.update("F1", { amountMl: 120, updatedAt: 50 });
    await a.syncNow();
    await b.syncNow();
    expect((await dbB.feedings.get("F1"))?.amountMl).toBe(120);
  });

  it("newest edit wins and tombstones propagate, including undo", async () => {
    const { dbA, dbB, a, b } = pair();
    await dbA.babies.add(baby());
    await dbA.feedings.add(feeding("F1"));
    const secret = await a.startSharing("BABY1");
    await b.joinShare(secret, "BABY1");

    await dbA.feedings.update("F1", { amountMl: 100, updatedAt: 10 });
    await dbB.feedings.update("F1", { amountMl: 200, updatedAt: 20 });
    await a.syncNow();
    await b.syncNow();
    await a.syncNow();
    expect((await dbA.feedings.get("F1"))?.amountMl).toBe(200);
    expect((await dbB.feedings.get("F1"))?.amountMl).toBe(200);

    await dbA.feedings.update("F1", { deletedAt: 30, updatedAt: 30 });
    await a.syncNow();
    await b.syncNow();
    expect((await dbB.feedings.get("F1"))?.deletedAt).toBe(30);

    await dbA.feedings.update("F1", { deletedAt: undefined, updatedAt: 40 });
    await a.syncNow();
    await b.syncNow();
    expect((await dbB.feedings.get("F1"))?.deletedAt).toBeUndefined();
  });

  it("does not push unchanged rows again, and does not echo received rows back", async () => {
    const { dbA, a, b, ta, tb } = pair();
    await dbA.babies.add(baby());
    await dbA.feedings.add(feeding("F1"));
    const secret = await a.startSharing("BABY1");
    await b.joinShare(secret, "BABY1");
    const pushedByA = ta.counters.pushes;
    await a.syncNow();
    await b.syncNow();
    await a.syncNow();
    expect(ta.counters.pushes).toBe(pushedByA);
    expect(tb.counters.pushes).toBe(0);
  });

  it("ignores rows for a different baby and keeps reminders/settings per device", async () => {
    const { dbA, dbB, a, b, store } = pair();
    await dbA.babies.add(baby());
    const secret = await a.startSharing("BABY1");
    await b.joinShare(secret, "BABY1");

    const keys = await deriveKeys(secret);
    const k = await rowKey(keys, "feedings", "EVIL");
    const { iv, ct } = await encryptPayload(keys, k, { t: "feedings", row: feeding("EVIL", { babyId: "OTHER" }) });
    await store.push(keys.room, [{ k, d: "X", iv, ct }]);
    await b.syncNow();
    expect(await dbB.feedings.get("EVIL")).toBeUndefined();
    expect(await dbB.reminders.count()).toBe(0);
  });

  it("syncs a long history (several pages and push batches) and survives overlapping sync calls", async () => {
    const { dbA, dbB, a, b } = pair(200);
    await dbA.babies.add(baby());
    await dbA.feedings.bulkAdd(Array.from({ length: 450 }, (_, i) => feeding(`F${i}`, { at: 1000 + i, amountMl: 60 + (i % 90) })));
    await dbA.diapers.bulkAdd(Array.from({ length: 120 }, (_, i) => diaper(`D${i}`, { at: 5000 + i })));
    const secret = await a.startSharing("BABY1");
    await b.joinShare(secret, "BABY1");
    expect(await dbB.feedings.count()).toBe(450);
    expect(await dbB.diapers.count()).toBe(120);

    await dbB.feedings.bulkAdd([feeding("N1", { at: 99_000 }), feeding("N2", { at: 99_001 })]);
    await Promise.all([b.syncNow(), b.syncNow(), a.syncNow()]);
    await Promise.all([b.syncNow(), a.syncNow(), a.syncNow()]);
    expect(await dbA.feedings.count()).toBe(452);
  });

  it("carries solid-food and diaper-detail fields to the other device", async () => {
    const { dbA, dbB, a, b } = pair();
    await dbA.babies.add(baby());
    await dbA.feedings.add(feeding("S1", { kind: "solid", food: "Peanut butter", firstTime: true, reaction: "mild", amountMl: undefined }));
    await dbA.diapers.add(diaper("D9", { type: "dirty", color: "green", consistency: "runny", rash: true }));
    const secret = await a.startSharing("BABY1");
    await b.joinShare(secret, "BABY1");
    expect(await dbB.feedings.get("S1")).toMatchObject({ kind: "solid", food: "Peanut butter", firstTime: true, reaction: "mild" });
    expect(await dbB.diapers.get("D9")).toMatchObject({ color: "green", consistency: "runny", rash: true });
  });

  it("edits with the same timestamp on both devices converge to one version", async () => {
    const { dbA, dbB, a, b, tb } = pair(200);
    await dbA.babies.add(baby());
    await dbA.feedings.add(feeding("F1"));
    const secret = await a.startSharing("BABY1");
    await b.joinShare(secret, "BABY1");

    await dbA.feedings.update("F1", { amountMl: 100, updatedAt: 77 });
    await dbB.feedings.update("F1", { amountMl: 200, updatedAt: 77 });
    for (let i = 0; i < 4; i++) {
      await a.syncNow();
      await b.syncNow();
    }
    const finalA = (await dbA.feedings.get("F1"))!.amountMl;
    const finalB = (await dbB.feedings.get("F1"))!.amountMl;
    expect(finalA).toBe(finalB);

    // Once settled, nothing keeps bouncing between the devices.
    const before = tb.counters.pushes;
    await a.syncNow();
    await b.syncNow();
    expect(tb.counters.pushes).toBe(before);
  });

  it("stopping removes the relay copy; the other device ends gracefully and keeps its data", async () => {
    const { dbA, dbB, a, b } = pair();
    await dbA.babies.add(baby());
    await dbA.feedings.add(feeding("F1"));
    const secret = await a.startSharing("BABY1");
    await b.joinShare(secret, "BABY1");

    await a.stopSharing("BABY1");
    expect(await dbA.shares.count()).toBe(0);
    await b.syncNow();
    expect((await dbB.shares.get("BABY1"))?.state).toBe("ended");
    expect(await dbB.feedings.count()).toBe(1);
    await expect(b.previewInvite(secret)).rejects.toBeInstanceOf(SyncHttpError);
  });
});
