import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppDB } from "@/db/schema";
import type { Baby, Feeding } from "@/db/types";
import { SyncHttpError, type Transport } from "@/features/sync/api";
import { createSyncEngine } from "@/features/sync/engine";
import { MAX_DRIFT_MS, nextVersion, observeVersion, resetClock } from "@/lib/clock";
import { RATE_RULES, clientKey, rateLimited } from "@/server/rate-limit";
import { hashToken, MemorySyncStore } from "@/server/sync-store";

describe("hybrid logical clock", () => {
  beforeEach(() => resetClock());

  it("stamps with the wall clock and never goes backwards", () => {
    expect(nextVersion(1_000)).toBe(1_000);
    expect(nextVersion(1_000)).toBe(1_001);
    // The phone clock jumps back: versions still move forward.
    expect(nextVersion(500)).toBe(1_002);
    expect(nextVersion(5_000)).toBe(5_000);
  });

  it("sorts a local edit after a partner version seen from a clock that runs ahead", () => {
    const now = 1_000_000;
    observeVersion(now + 10 * 60_000, now);
    expect(nextVersion(now)).toBe(now + 10 * 60_000 + 1);
  });

  it("does not follow a partner clock that is wildly wrong", () => {
    const now = 1_000_000;
    observeVersion(now + 365 * 86_400_000, now);
    expect(nextVersion(now)).toBe(now + MAX_DRIFT_MS + 1);
    observeVersion(Number.NaN, now);
    expect(nextVersion(now)).toBe(now + MAX_DRIFT_MS + 2);
  });
});

describe("sync with a partner whose clock runs ahead", () => {
  beforeEach(() => resetClock());

  const baby: Baby = { id: "BABY1", name: "Ada", birthDate: "2026-01-01", color: "#e07a5f", createdAt: 1, updatedAt: 1 };
  const feeding: Feeding = { id: "F1", babyId: "BABY1", kind: "bottle", at: 1000, tz: "UTC", amountMl: 90, createdAt: 1, updatedAt: 1 };

  function transport(store: MemorySyncStore): Transport {
    const auth = async (keys: { room: string; token: string }) => {
      if ((await store.check(keys.room, hashToken(keys.token))) !== "ok") throw new SyncHttpError(404);
    };
    return {
      enabled: async () => true,
      createRoom: async (keys) => void (await store.create(keys.room, hashToken(keys.token))),
      push: async (keys, items) => {
        await auth(keys);
        await store.push(keys.room, items);
      },
      pull: async (keys, since) => {
        await auth(keys);
        return store.pull(keys.room, since, 100);
      },
      deleteRoom: async (keys) => {
        await auth(keys);
        await store.remove(keys.room);
      },
    };
  }

  it("keeps the edit that was made last, even though its wall-clock time is earlier", async () => {
    const store = new MemorySyncStore();
    const dbA = new AppDB("hlc-a");
    const dbB = new AppDB("hlc-b");
    const a = createSyncEngine({ db: dbA, transport: transport(store), deviceId: async () => "A" });
    const b = createSyncEngine({ db: dbB, transport: transport(store), deviceId: async () => "B" });
    await dbA.babies.add(baby);
    await dbA.feedings.add(feeding);
    const secret = await a.startSharing("BABY1");
    await b.joinShare(secret, "BABY1");

    const realNow = Date.now();
    // Phone A is 10 minutes fast.
    await dbA.feedings.update("F1", { amountMl: 120, updatedAt: realNow + 10 * 60_000 });
    await a.syncNow();
    await b.syncNow();
    expect((await dbB.feedings.get("F1"))?.amountMl).toBe(120);

    // Afterwards, the partner corrects it on phone B, whose clock is right.
    await dbB.feedings.update("F1", { amountMl: 150, updatedAt: nextVersion(realNow) });
    await b.syncNow();
    await a.syncNow();
    expect((await dbA.feedings.get("F1"))?.amountMl).toBe(150);
    expect((await dbB.feedings.get("F1"))?.amountMl).toBe(150);
  });
});

describe("shared rate limit", () => {
  const req = (ip: string) => new Request("https://app.test/api/x", { headers: { "x-forwarded-for": `${ip}, 10.0.0.1` } });
  const rule = { bucket: "test", limit: 3, windowSec: 60 };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("hashes the caller address instead of keeping it", () => {
    const key = clientKey(req("203.0.113.7"));
    expect(key).not.toContain("203");
    expect(key).toHaveLength(16);
    expect(clientKey(req("203.0.113.7"))).toBe(key);
    expect(clientKey(req("203.0.113.8"))).not.toBe(key);
  });

  it("counts per caller in memory when Redis is not configured", async () => {
    vi.stubEnv("SYNC_STORE", "memory");
    const now = 1_000_000;
    for (let i = 0; i < 3; i++) expect(await rateLimited(req("198.51.100.1"), rule, now)).toBe(false);
    expect(await rateLimited(req("198.51.100.1"), rule, now)).toBe(true);
    expect(await rateLimited(req("198.51.100.2"), rule, now)).toBe(false);
    expect(await rateLimited(req("198.51.100.1"), rule, now + 61_000)).toBe(false);
  });

  it("uses one Redis counter shared by every server instance", async () => {
    vi.stubEnv("SYNC_STORE", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "tok");
    const counts = new Map<string, number>();
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const [[, key]] = JSON.parse(String(init.body)) as [string, string][];
      const next = (counts.get(key) ?? 0) + 1;
      counts.set(key, next);
      return new Response(JSON.stringify([{ result: next }, { result: 1 }]));
    });
    vi.stubGlobal("fetch", fetchMock);

    const now = 2_000_000;
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await rateLimited(req("192.0.2.1"), rule, now));
    expect(results).toEqual([false, false, false, true]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://redis.test/pipeline");
    expect(String(init.body)).not.toContain("192.0.2.1");
    expect(String(init.body)).toContain("EXPIRE");
  });

  it("falls back to the local count when Redis fails", async () => {
    vi.stubEnv("SYNC_STORE", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "tok");
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("down"))));
    const tight = { ...rule, bucket: "fallback", limit: 1 };
    expect(await rateLimited(req("192.0.2.9"), tight, 3_000_000)).toBe(false);
    expect(await rateLimited(req("192.0.2.9"), tight, 3_000_000)).toBe(true);
  });

  it("gives room creation a tighter budget than normal sync", () => {
    expect(RATE_RULES.roomCreate.limit).toBeLessThan(RATE_RULES.sync.limit);
  });
});
