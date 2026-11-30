import { createHash, timingSafeEqual } from "node:crypto";

/** One opaque, client-encrypted row. The relay never sees what is inside `ct`. */
export interface SyncItem {
  /** Opaque row key (keyed hash of table + id); lets the relay keep only the latest version of each row. */
  k: string;
  /** Id of the device that wrote it, so a device can skip its own echoes. */
  d: string;
  iv: string;
  ct: string;
}
export interface StoredItem extends SyncItem {
  seq: number;
}
export interface PullResult {
  items: StoredItem[];
  cursor: number;
  more: boolean;
}

export interface SyncStore {
  create(room: string, tokenHash: string): Promise<"created" | "exists" | "conflict">;
  check(room: string, tokenHash: string): Promise<"ok" | "missing" | "denied">;
  push(room: string, items: SyncItem[]): Promise<void>;
  pull(room: string, since: number, limit: number): Promise<PullResult>;
  remove(room: string): Promise<void>;
}

/** Rooms that nobody has written to for this long are dropped. */
export const ROOM_TTL_SECONDS = 180 * 24 * 60 * 60;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---- in-memory store (tests and local development only) -------------------

interface MemoryRoom {
  auth: string;
  seq: number;
  idx: Map<string, number>;
  log: Map<number, StoredItem>;
}

export class MemorySyncStore implements SyncStore {
  private rooms = new Map<string, MemoryRoom>();

  async create(room: string, tokenHash: string) {
    const existing = this.rooms.get(room);
    if (existing) return sameHash(existing.auth, tokenHash) ? ("exists" as const) : ("conflict" as const);
    this.rooms.set(room, { auth: tokenHash, seq: 0, idx: new Map(), log: new Map() });
    return "created" as const;
  }

  async check(room: string, tokenHash: string) {
    const r = this.rooms.get(room);
    if (!r) return "missing" as const;
    return sameHash(r.auth, tokenHash) ? ("ok" as const) : ("denied" as const);
  }

  async push(room: string, items: SyncItem[]) {
    const r = this.rooms.get(room);
    if (!r) return;
    for (const item of items) {
      const old = r.idx.get(item.k);
      if (old !== undefined) r.log.delete(old);
      const seq = ++r.seq;
      r.idx.set(item.k, seq);
      r.log.set(seq, { ...item, seq });
    }
  }

  async pull(room: string, since: number, limit: number): Promise<PullResult> {
    const r = this.rooms.get(room);
    if (!r) return { items: [], cursor: since, more: false };
    const after = [...r.log.values()].filter((i) => i.seq > since).sort((a, b) => a.seq - b.seq);
    const items = after.slice(0, limit);
    return { items, cursor: items.length ? items[items.length - 1].seq : since, more: after.length > limit };
  }

  async remove(room: string) {
    this.rooms.delete(room);
  }
}

// ---- Upstash Redis over its REST API (no extra dependency) ----------------

type Command = (string | number)[];

class RedisSyncStore implements SyncStore {
  constructor(
    private readonly url: string,
    private readonly token: string,
  ) {}

  private async call(path: "pipeline" | "multi-exec", commands: Command[]): Promise<unknown[]> {
    const res = await fetch(`${this.url}/${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" },
      body: JSON.stringify(commands),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`redis-${res.status}`);
    const out = (await res.json()) as { result?: unknown; error?: string }[];
    const failed = out.find((o) => o.error);
    if (failed) throw new Error("redis-command-failed");
    return out.map((o) => o.result);
  }

  private keys(room: string) {
    const p = `mbl:${room}`;
    return { auth: `${p}:auth`, seq: `${p}:seq`, idx: `${p}:idx`, data: `${p}:data`, log: `${p}:log` };
  }

  async create(room: string, tokenHash: string) {
    const k = this.keys(room);
    const [set] = await this.call("pipeline", [["SET", k.auth, tokenHash, "NX", "EX", ROOM_TTL_SECONDS]]);
    if (set === "OK") return "created" as const;
    const [stored] = await this.call("pipeline", [["GET", k.auth]]);
    return typeof stored === "string" && sameHash(stored, tokenHash) ? ("exists" as const) : ("conflict" as const);
  }

  async check(room: string, tokenHash: string) {
    const [stored] = await this.call("pipeline", [["GET", this.keys(room).auth]]);
    if (typeof stored !== "string") return "missing" as const;
    return sameHash(stored, tokenHash) ? ("ok" as const) : ("denied" as const);
  }

  async push(room: string, items: SyncItem[]) {
    if (items.length === 0) return;
    const k = this.keys(room);
    const [last, olds] = await this.call("pipeline", [
      ["INCRBY", k.seq, items.length],
      ["HMGET", k.idx, ...items.map((i) => i.k)],
    ]);
    const first = Number(last) - items.length + 1;
    const previous = olds as (string | null)[];
    const writes: Command[] = [];
    items.forEach((item, i) => {
      const seq = first + i;
      const old = previous[i];
      if (old) writes.push(["ZREM", k.log, old], ["HDEL", k.data, old]);
      writes.push(
        ["HSET", k.idx, item.k, seq],
        ["HSET", k.data, seq, JSON.stringify({ k: item.k, d: item.d, iv: item.iv, ct: item.ct })],
        ["ZADD", k.log, seq, seq],
      );
    });
    for (const key of [k.auth, k.seq, k.idx, k.data, k.log]) writes.push(["EXPIRE", key, ROOM_TTL_SECONDS]);
    await this.call("multi-exec", writes);
  }

  async pull(room: string, since: number, limit: number): Promise<PullResult> {
    const k = this.keys(room);
    const [members] = await this.call("pipeline", [["ZRANGEBYSCORE", k.log, `(${since}`, "+inf", "LIMIT", 0, limit + 1]]);
    const seqs = (members as string[]).map(Number);
    const page = seqs.slice(0, limit);
    if (page.length === 0) return { items: [], cursor: since, more: false };
    const [blobs] = await this.call("pipeline", [["HMGET", k.data, ...page]]);
    const items: StoredItem[] = [];
    (blobs as (string | null)[]).forEach((blob, i) => {
      if (!blob) return;
      try {
        items.push({ ...(JSON.parse(blob) as SyncItem), seq: page[i] });
      } catch {
        // A corrupt entry is skipped; the cursor still moves past it.
      }
    });
    return { items, cursor: page[page.length - 1], more: seqs.length > limit };
  }

  async remove(room: string) {
    const k = this.keys(room);
    await this.call("pipeline", [["DEL", k.auth, k.seq, k.idx, k.data, k.log]]);
  }
}

/** Returns null when no store is configured, which keeps sharing fully optional. */
export function getSyncStore(): SyncStore | null {
  const env = process.env;
  const g = globalThis as { __mblMemorySyncStore?: MemorySyncStore };
  if (env.SYNC_STORE === "memory") return (g.__mblMemorySyncStore ??= new MemorySyncStore());
  const url = (env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL)?.replace(/\/$/, "");
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  return url && token ? new RedisSyncStore(url, token) : null;
}
