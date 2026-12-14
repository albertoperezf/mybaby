import type { z } from "zod";
import type { AppDB } from "@/db/schema";
import type { ID, Share, SyncKnown } from "@/db/types";
import { babySchema, bathSchema, diaperSchema, feedingSchema, measurementSchema, medicationSchema, milestoneSchema, sleepSchema, vaccineSchema, visitSchema } from "@/db/zod";
import { observeVersion } from "@/lib/clock";
import { decryptPayload, deriveKeys, encryptPayload, newSecret, rowKey, type SyncKeys } from "./crypto";
import { SyncHttpError, type Transport, type WireItem } from "./api";

type Row = { id: string; updatedAt: number; babyId?: string };

// Reminders and settings stay per parent on purpose.
const SCHEMAS = {
  babies: babySchema,
  feedings: feedingSchema,
  diapers: diaperSchema,
  measurements: measurementSchema,
  sleeps: sleepSchema,
  medications: medicationSchema,
  vaccines: vaccineSchema,
  visits: visitSchema,
  milestones: milestoneSchema,
  baths: bathSchema,
} satisfies Record<string, z.ZodType>;
type SyncTable = keyof typeof SCHEMAS;
export const SYNC_TABLES = Object.keys(SCHEMAS) as SyncTable[];
const CHILD_TABLES = SYNC_TABLES.filter((t) => t !== "babies");

const PUSH_CHUNK = 100;
export const POLL_MS = 15_000;
const DEBOUNCE_MS = 1_500;

/** Key-sorted JSON of a row as the schema sees it, so every device compares identical strings. */
export function canonicalRow(table: SyncTable, row: unknown): string {
  const parsed = SCHEMAS[table].safeParse(row);
  const value = parsed.success ? parsed.data : row;
  const sort = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sort)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])]))
        : v;
  return JSON.stringify(sort(value));
}

export interface EngineDeps {
  db: AppDB;
  transport: Transport;
  deviceId: () => Promise<string>;
}

export type JoinPreview = { babyId: ID; name: string };

export function createSyncEngine({ db, transport, deviceId }: EngineDeps) {
  const keyCache = new Map<string, Promise<SyncKeys>>();
  const keysFor = (secret: string) => {
    let k = keyCache.get(secret);
    if (!k) keyCache.set(secret, (k = deriveKeys(secret)));
    return k;
  };

  const owns = (table: SyncTable, row: Row, babyId: ID) => (table === "babies" ? row.id === babyId : row.babyId === babyId);

  async function localRows(babyId: ID): Promise<{ table: SyncTable; row: Row }[]> {
    const out: { table: SyncTable; row: Row }[] = [];
    const baby = await db.babies.get(babyId);
    if (baby) out.push({ table: "babies", row: baby });
    for (const table of CHILD_TABLES) {
      const rows = await db.table<Row, string>(table).where("babyId").equals(babyId).toArray();
      for (const row of rows) out.push({ table, row });
    }
    return out;
  }

  const knownKey = (table: SyncTable, id: string) => `${table}:${id}`;

  async function pushDirty(share: Share, keys: SyncKeys): Promise<void> {
    const rows = await localRows(share.babyId);
    const known = await db.syncKnown.bulkGet(rows.map((r) => knownKey(r.table, r.row.id)));
    const dirty = rows.filter((r, i) => known[i]?.updatedAt !== r.row.updatedAt);
    if (dirty.length === 0) return;
    const me = await deviceId();
    for (let i = 0; i < dirty.length; i += PUSH_CHUNK) {
      const chunk = dirty.slice(i, i + PUSH_CHUNK);
      const items: WireItem[] = await Promise.all(
        chunk.map(async ({ table, row }) => {
          const k = await rowKey(keys, table, row.id);
          return { k, d: me, ...(await encryptPayload(keys, k, { t: table, row })) };
        }),
      );
      await transport.push(keys, items);
      await db.syncKnown.bulkPut(chunk.map(({ table, row }): SyncKnown => ({ key: knownKey(table, row.id), babyId: share.babyId, updatedAt: row.updatedAt })));
    }
  }

  function parsePayload(payload: unknown, babyId: ID): { table: SyncTable; row: Row } | null {
    if (typeof payload !== "object" || payload === null) return null;
    const { t, row } = payload as { t?: unknown; row?: unknown };
    if (typeof t !== "string" || !(t in SCHEMAS)) return null;
    const table = t as SyncTable;
    const parsed = SCHEMAS[table].safeParse(row);
    if (!parsed.success) return null;
    const data = parsed.data as Row;
    return owns(table, data, babyId) ? { table, row: data } : null;
  }

  /**
   * Newest `updatedAt` wins. Equal timestamps with different content are settled the same way on every
   * device (by comparing the rows' canonical JSON), and a local winner is re-pushed so both sides converge.
   */
  async function applyRows(babyId: ID, rows: { table: SyncTable; row: Row }[]): Promise<void> {
    if (rows.length === 0) return;
    await db.transaction("rw", [...SYNC_TABLES.map((t) => db.table(t)), db.syncKnown], async () => {
      for (const table of SYNC_TABLES) {
        const group = rows.filter((r) => r.table === table).map((r) => r.row);
        if (group.length === 0) continue;
        const t = db.table<Row, string>(table);
        const current = await t.bulkGet(group.map((r) => r.id));
        const put: Row[] = [];
        const known: SyncKnown[] = [];
        const repush: string[] = [];
        group.forEach((row, i) => {
          const cur = current[i];
          // Never let a row move between babies, even if two ids ever collide.
          if (cur && table !== "babies" && cur.babyId !== babyId) return;
          const mark = () => known.push({ key: knownKey(table, row.id), babyId, updatedAt: row.updatedAt });
          if (!cur || row.updatedAt > cur.updatedAt) {
            put.push(row);
            mark();
          } else if (row.updatedAt === cur.updatedAt) {
            const incoming = canonicalRow(table, row);
            const local = canonicalRow(table, cur);
            if (incoming === local) mark();
            else if (incoming > local) {
              put.push(row);
              mark();
            } else repush.push(knownKey(table, row.id));
          }
        });
        await t.bulkPut(put);
        await db.syncKnown.bulkPut(known);
        await db.syncKnown.bulkDelete(repush);
      }
    });
  }

  async function pull(share: Share, keys: SyncKeys): Promise<void> {
    const me = await deviceId();
    let cursor = share.cursor;
    for (;;) {
      const page = await transport.pull(keys, cursor);
      const rows: { table: SyncTable; row: Row }[] = [];
      for (const item of page.items) {
        if (item.d === me) continue;
        try {
          const parsed = parsePayload(await decryptPayload(keys, item.k, item.iv, item.ct), share.babyId);
          if (parsed) {
            rows.push(parsed);
            observeVersion(parsed.row.updatedAt);
          }
        } catch {
          // Not decryptable with this secret: ignore it rather than fail the whole sync.
        }
      }
      await applyRows(share.babyId, rows);
      if (page.cursor !== cursor) {
        cursor = page.cursor;
        await db.shares.update(share.babyId, { cursor });
      }
      if (!page.more || page.items.length === 0) return;
    }
  }

  async function syncShare(share: Share): Promise<void> {
    let state: Share["state"] = "ok";
    try {
      const keys = await keysFor(share.secret);
      await pull(share, keys);
      await pushDirty(share, keys);
    } catch (e) {
      const status = e instanceof SyncHttpError ? e.status : -1;
      state = status === 404 || status === 401 || status === 403 ? "ended" : status === 0 ? "offline" : "error";
    }
    await db.shares.update(share.babyId, state === "ok" ? { state, lastSyncAt: Date.now() } : { state });
  }

  async function cycle(): Promise<void> {
    const shares = await db.shares.toArray();
    for (const share of shares) if (share.state !== "ended") await syncShare(share);
  }

  async function withLock(fn: () => Promise<void>): Promise<void> {
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    if (!locks) return fn();
    // Another tab already syncing is enough; skip instead of queueing.
    await locks.request("mybabylog-sync", { ifAvailable: true }, async (lock) => {
      if (lock) await fn();
    });
  }

  let inFlight: Promise<void> | null = null;
  let queued = false;
  /** Pull then push for every active share; overlapping calls collapse into one follow-up run. */
  function syncNow(): Promise<void> {
    if (inFlight) {
      queued = true;
      return inFlight;
    }
    inFlight = (async () => {
      do {
        queued = false;
        await withLock(cycle);
      } while (queued);
    })().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  /** Creates the encrypted room and uploads the baby's history. Returns the secret for the invite link. */
  async function startSharing(babyId: ID): Promise<string> {
    const existing = await db.shares.get(babyId);
    if (existing) return existing.secret;
    if (!(await transport.enabled())) throw new SyncHttpError(503);
    const secret = newSecret();
    const keys = await keysFor(secret);
    await transport.createRoom(keys);
    const share: Share = { babyId, secret, cursor: 0, state: "ok", createdAt: Date.now() };
    await db.shares.put(share);
    try {
      await pushDirty(share, keys);
    } catch (e) {
      await db.shares.delete(babyId);
      await db.syncKnown.where("babyId").equals(babyId).delete();
      await transport.deleteRoom(keys).catch(() => undefined);
      throw e;
    }
    await db.shares.update(babyId, { lastSyncAt: Date.now() });
    return secret;
  }

  /** Reads the room just far enough to find which baby the invite is for. */
  async function previewInvite(secret: string): Promise<JoinPreview> {
    const keys = await keysFor(secret);
    let cursor = 0;
    for (;;) {
      const page = await transport.pull(keys, cursor);
      for (const item of page.items) {
        try {
          const payload = (await decryptPayload(keys, item.k, item.iv, item.ct)) as { t?: string; row?: unknown };
          if (payload.t !== "babies") continue;
          const baby = babySchema.safeParse(payload.row);
          if (baby.success) return { babyId: baby.data.id, name: baby.data.name };
        } catch {
          // skip
        }
      }
      if (!page.more || page.items.length === 0) throw new SyncHttpError(404);
      cursor = page.cursor;
    }
  }

  /** Adds the shared baby to this device and downloads everything. Returns false if already joined. */
  async function joinShare(secret: string, babyId: ID): Promise<boolean> {
    if (await db.shares.get(babyId)) return false;
    const keys = await keysFor(secret);
    const share: Share = { babyId, secret, cursor: 0, state: "ok", createdAt: Date.now() };
    await db.shares.put(share);
    try {
      await pull(share, keys);
    } catch (e) {
      await db.shares.delete(babyId);
      await db.syncKnown.where("babyId").equals(babyId).delete();
      throw e;
    }
    await db.shares.update(babyId, { lastSyncAt: Date.now() });
    await db.settings.put({ key: "activeBabyId", value: babyId });
    return true;
  }

  async function removeShareLocally(babyId: ID): Promise<void> {
    await db.shares.delete(babyId);
    await db.syncKnown.where("babyId").equals(babyId).delete();
  }

  /** Deletes the encrypted copy for both parents; each phone keeps its own data. */
  async function stopSharing(babyId: ID): Promise<void> {
    const share = await db.shares.get(babyId);
    if (!share) return;
    try {
      await transport.deleteRoom(await keysFor(share.secret));
    } catch (e) {
      // Already gone (or access revoked) counts as stopped.
      if (!(e instanceof SyncHttpError && [401, 403, 404].includes(e.status))) throw e;
    }
    await removeShareLocally(babyId);
  }

  /** Keeps syncing while the app is open: after local edits, on focus/reconnect, and on a slow poll. */
  function start(): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void syncNow(), DEBOUNCE_MS);
    };
    const tick = () => {
      if (document.visibilityState === "visible") void syncNow();
    };
    const tables = SYNC_TABLES.map((t) => db.table(t));
    for (const table of tables) {
      table.hook("creating", soon);
      table.hook("updating", soon);
      table.hook("deleting", soon);
    }
    const poll = setInterval(tick, POLL_MS);
    window.addEventListener("online", tick);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    tick();
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      window.removeEventListener("online", tick);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
      for (const table of tables) {
        table.hook("creating").unsubscribe(soon);
        table.hook("updating").unsubscribe(soon);
        table.hook("deleting").unsubscribe(soon);
      }
    };
  }

  return { syncNow, startSharing, previewInvite, joinShare, stopSharing, removeShareLocally, start };
}

export type SyncEngine = ReturnType<typeof createSyncEngine>;
