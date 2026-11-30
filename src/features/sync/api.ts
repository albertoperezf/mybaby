import type { SyncKeys } from "./crypto";

export interface WireItem {
  k: string;
  d: string;
  iv: string;
  ct: string;
}
export interface WireStored extends WireItem {
  seq: number;
}
export interface WirePage {
  items: WireStored[];
  cursor: number;
  more: boolean;
}

/** HTTP status 0 means the network itself failed. */
export class SyncHttpError extends Error {
  constructor(public readonly status: number) {
    super(`sync-http-${status}`);
  }
}

export interface Transport {
  enabled(): Promise<boolean>;
  createRoom(keys: SyncKeys): Promise<void>;
  push(keys: SyncKeys, items: WireItem[]): Promise<void>;
  pull(keys: SyncKeys, since: number): Promise<WirePage>;
  deleteRoom(keys: SyncKeys): Promise<void>;
}

async function request(path: string, init: RequestInit & { token?: string }): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { "content-type": "application/json", ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) },
      cache: "no-store",
    });
  } catch {
    throw new SyncHttpError(0);
  }
  if (!res.ok) throw new SyncHttpError(res.status);
  return res;
}

const post = (path: string, keys: SyncKeys, body: Record<string, unknown>) =>
  request(path, { method: "POST", token: keys.token, body: JSON.stringify({ room: keys.room, ...body }) });

export const httpTransport: Transport = {
  async enabled() {
    try {
      const res = await request("/api/sync/config", { method: "GET" });
      return ((await res.json()) as { enabled?: boolean }).enabled === true;
    } catch {
      return false;
    }
  },
  async createRoom(keys) {
    await post("/api/sync/room", keys, {});
  },
  async push(keys, items) {
    await post("/api/sync/push", keys, { items });
  },
  async pull(keys, since) {
    return (await (await post("/api/sync/pull", keys, { since })).json()) as WirePage;
  },
  async deleteRoom(keys) {
    await request(`/api/sync/room?room=${encodeURIComponent(keys.room)}`, { method: "DELETE", token: keys.token });
  },
};
