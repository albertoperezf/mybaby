import { beforeAll, describe, expect, it } from "vitest";
import { deriveKeys, newSecret } from "@/features/sync/crypto";

type Handler = (req: Request) => Promise<Response>;
let config: { GET: () => Promise<Response> };
let room: { POST: Handler; DELETE: Handler };
let push: { POST: Handler };
let pull: { POST: Handler };

beforeAll(async () => {
  process.env.SYNC_STORE = "memory";
  config = await import("@/app/api/sync/config/route");
  room = await import("@/app/api/sync/room/route");
  push = await import("@/app/api/sync/push/route");
  pull = await import("@/app/api/sync/pull/route");
});

const req = (url: string, init: { method: string; token?: string; body?: unknown }) =>
  new Request(`http://localhost${url}`, {
    method: init.method,
    headers: { "content-type": "application/json", ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

const item = (k: string) => ({ k, d: "A", iv: "AAAAAAAAAAAAAAAA", ct: "Y2lwaGVydGV4dA" });

describe("sync API", () => {
  it("reports it is enabled when a store is configured", async () => {
    expect(await (await config.GET()).json()).toEqual({ enabled: true });
  });

  it("creates a room, authenticates every call, and exchanges opaque items", async () => {
    const keys = await deriveKeys(newSecret());
    const other = await deriveKeys(newSecret());
    const k1 = "k".repeat(24);

    expect((await room.POST(req("/api/sync/room", { method: "POST", token: keys.token, body: { room: keys.room } }))).status).toBe(200);
    // Same token again is fine; a different token cannot take the room.
    expect((await room.POST(req("/api/sync/room", { method: "POST", token: keys.token, body: { room: keys.room } }))).status).toBe(200);
    expect((await room.POST(req("/api/sync/room", { method: "POST", token: other.token, body: { room: keys.room } }))).status).toBe(409);

    const push1 = (token: string | undefined, items: unknown[]) =>
      push.POST(req("/api/sync/push", { method: "POST", token, body: { room: keys.room, items } }));
    expect((await push1(undefined, [item(k1)])).status).toBe(401);
    expect((await push1(other.token, [item(k1)])).status).toBe(403);
    expect((await push1(keys.token, [{ ...item(k1), iv: "short" }])).status).toBe(400);
    expect((await push1(keys.token, [])).status).toBe(400);
    expect((await push1(keys.token, [item(k1)])).status).toBe(200);

    const res = await pull.POST(req("/api/sync/pull", { method: "POST", token: keys.token, body: { room: keys.room, since: 0 } }));
    const page = (await res.json()) as { items: { k: string; seq: number }[]; cursor: number; more: boolean };
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(page.items.map((i) => i.k)).toEqual([k1]);
    expect(page.more).toBe(false);

    const unknownRoom = await deriveKeys(newSecret());
    expect((await pull.POST(req("/api/sync/pull", { method: "POST", token: unknownRoom.token, body: { room: unknownRoom.room, since: 0 } }))).status).toBe(404);
  });

  it("only the token holder can delete a room", async () => {
    const keys = await deriveKeys(newSecret());
    const other = await deriveKeys(newSecret());
    await room.POST(req("/api/sync/room", { method: "POST", token: keys.token, body: { room: keys.room } }));
    const del = (token: string) => room.DELETE(req(`/api/sync/room?room=${keys.room}`, { method: "DELETE", token }));
    expect((await del(other.token)).status).toBe(403);
    expect((await del(keys.token)).status).toBe(200);
    expect((await del(keys.token)).status).toBe(404);
  });
});
