import { z } from "zod";
import { json } from "@/server/push";
import { authorize, MAX_PULL_ITEMS, readBody, roomSchema } from "@/server/sync";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  room: roomSchema,
  since: z.number().int().nonnegative(),
  limit: z.number().int().min(1).max(MAX_PULL_ITEMS).default(MAX_PULL_ITEMS),
});

// POST (not GET) so service-worker runtime caching never serves a stale page of changes.
export async function POST(request: Request) {
  const body = await readBody(request);
  if (body instanceof Response) return body;
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return json({ error: "invalid-body" }, 400);

  const auth = await authorize(request, parsed.data.room, { mustExist: true });
  if (auth instanceof Response) return auth;
  try {
    return json(await auth.store.pull(parsed.data.room, parsed.data.since, parsed.data.limit));
  } catch {
    return json({ error: "store-unavailable" }, 502);
  }
}
