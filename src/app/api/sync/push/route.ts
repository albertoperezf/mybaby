import { z } from "zod";
import { json } from "@/server/push";
import { authorize, itemSchema, MAX_PUSH_ITEMS, readBody, roomSchema } from "@/server/sync";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ room: roomSchema, items: z.array(itemSchema).min(1).max(MAX_PUSH_ITEMS) });

export async function POST(request: Request) {
  const body = await readBody(request);
  if (body instanceof Response) return body;
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return json({ error: "invalid-body" }, 400);

  const auth = await authorize(request, parsed.data.room, { mustExist: true });
  if (auth instanceof Response) return auth;

  // Keep only the last version of each row inside one batch.
  const latest = new Map(parsed.data.items.map((i) => [i.k, i]));
  try {
    await auth.store.push(parsed.data.room, [...latest.values()]);
    return json({ ok: true });
  } catch {
    return json({ error: "store-unavailable" }, 502);
  }
}
