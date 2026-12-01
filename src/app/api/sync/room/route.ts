import { z } from "zod";
import { json } from "@/server/push";
import { RATE_RULES, rateLimited } from "@/server/rate-limit";
import { authorize, readBody, roomSchema } from "@/server/sync";

export const dynamic = "force-dynamic";

/** Creates a room. The token is only ever stored as a hash. */
export async function POST(request: Request) {
  const body = await readBody(request);
  if (body instanceof Response) return body;
  const parsed = z.object({ room: roomSchema }).safeParse(body);
  if (!parsed.success) return json({ error: "invalid-body" }, 400);

  const auth = await authorize(request, parsed.data.room, { mustExist: false });
  if (auth instanceof Response) return auth;
  // Rooms take storage, so creating them has its own, tighter limit.
  if (await rateLimited(request, RATE_RULES.roomCreate)) return json({ error: "rate-limited" }, 429, { "retry-after": "3600" });
  try {
    const result = await auth.store.create(parsed.data.room, auth.tokenHash);
    return result === "conflict" ? json({ error: "room-taken" }, 409) : json({ ok: true });
  } catch {
    return json({ error: "store-unavailable" }, 502);
  }
}

/** Ends sharing for everyone: the encrypted copy is deleted from the relay. */
export async function DELETE(request: Request) {
  const room = new URL(request.url).searchParams.get("room") ?? "";
  const auth = await authorize(request, room, { mustExist: true });
  if (auth instanceof Response) return auth;
  try {
    await auth.store.remove(room);
    return json({ ok: true });
  } catch {
    return json({ error: "store-unavailable" }, 502);
  }
}
