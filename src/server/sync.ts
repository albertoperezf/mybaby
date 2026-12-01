import { z } from "zod";
import { guardAppRequest, json } from "./push";
import { RATE_RULES, rateLimited } from "./rate-limit";
import { getSyncStore, hashToken, type SyncStore } from "./sync-store";

const b64url = /^[A-Za-z0-9_-]+$/;
export const roomSchema = z.string().regex(/^[A-Za-z0-9_-]{16,32}$/);

export const itemSchema = z.object({
  k: z.string().min(16).max(64).regex(b64url),
  d: z.string().min(1).max(64),
  iv: z.string().length(16).regex(b64url),
  ct: z.string().min(1).max(60_000).regex(b64url),
});

export const MAX_BODY_CHARS = 2_000_000;
export const MAX_PUSH_ITEMS = 100;
export const MAX_PULL_ITEMS = 200;

/** Parses a size-capped JSON body sent by the app, or returns the error response. */
export async function readBody(request: Request): Promise<unknown | Response> {
  const rejected = guardAppRequest(request, MAX_BODY_CHARS);
  if (rejected) return rejected;
  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return json({ error: "too-large" }, 413);
  try {
    return JSON.parse(text);
  } catch {
    return json({ error: "invalid-json" }, 400);
  }
}

/** Common checks: store configured, not rate limited, and the bearer token matches the room. */
export async function authorize(request: Request, room: string, opts: { mustExist: boolean }): Promise<{ store: SyncStore; tokenHash: string } | Response> {
  const store = getSyncStore();
  if (!store) return json({ error: "sync-not-configured" }, 503);
  if (await rateLimited(request, RATE_RULES.sync)) return json({ error: "rate-limited" }, 429, { "retry-after": "60" });

  if (!roomSchema.safeParse(room).success) return json({ error: "invalid-room" }, 400);
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return json({ error: "unauthorized" }, 401);
  const tokenHash = hashToken(token);

  if (opts.mustExist) {
    let verdict: Awaited<ReturnType<SyncStore["check"]>>;
    try {
      verdict = await store.check(room, tokenHash);
    } catch {
      return json({ error: "store-unavailable" }, 502);
    }
    if (verdict === "missing") return json({ error: "room-not-found" }, 404);
    if (verdict === "denied") return json({ error: "unauthorized" }, 403);
  }
  return { store, tokenHash };
}
