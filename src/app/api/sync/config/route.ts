import { json } from "@/server/push";
import { getSyncStore } from "@/server/sync-store";

export const dynamic = "force-dynamic";

/** Lets the app hide sharing when this deployment has no relay storage configured. */
export async function GET() {
  return json({ enabled: getSyncStore() !== null });
}
