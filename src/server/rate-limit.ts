import { createHash } from "node:crypto";

export interface RateRule {
  bucket: string;
  limit: number;
  windowSec: number;
}

export const RATE_RULES = {
  push: { bucket: "push", limit: 60, windowSec: 600 },
  sync: { bucket: "sync", limit: 600, windowSec: 600 },
  roomCreate: { bucket: "room", limit: 20, windowSec: 3600 },
  feedback: { bucket: "feedback", limit: 5, windowSec: 3600 },
} satisfies Record<string, RateRule>;

/** A short hash of the caller's IP, so Redis never stores raw addresses. */
export function clientKey(request: Request): string {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
  return createHash("sha256").update(ip).digest("base64url").slice(0, 16);
}

const hits = new Map<string, number[]>();
function memoryLimited(key: string, rule: RateRule, now: number): boolean {
  const windowMs = rule.windowSec * 1000;
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > rule.limit;
}

function redisConfig(): { url: string; token: string } | null {
  const env = process.env;
  if (env.SYNC_STORE === "memory") return null;
  const url = (env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL)?.replace(/\/$/, "");
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

/**
 * Fixed-window counter shared by every server instance through Upstash Redis when it is configured.
 * If Redis is missing or slow, it falls back to a per-instance count rather than blocking real users.
 */
export async function rateLimited(request: Request, rule: RateRule, now = Date.now()): Promise<boolean> {
  const key = `${rule.bucket}:${clientKey(request)}`;
  const redis = redisConfig();
  if (redis) {
    const redisKey = `mbl:rl:${key}:${Math.floor(now / (rule.windowSec * 1000))}`;
    try {
      const res = await fetch(`${redis.url}/pipeline`, {
        method: "POST",
        headers: { authorization: `Bearer ${redis.token}`, "content-type": "application/json" },
        body: JSON.stringify([
          ["INCR", redisKey],
          ["EXPIRE", redisKey, rule.windowSec + 5],
        ]),
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        const [count] = (await res.json()) as { result?: unknown }[];
        if (typeof count?.result === "number") return count.result > rule.limit;
      }
    } catch {
      // fall through to the local count
    }
  }
  return memoryLimited(key, rule, now);
}
