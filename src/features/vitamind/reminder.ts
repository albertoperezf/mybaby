import { ulid } from "ulid";
import { db } from "@/db/schema";
import { deviceId, getSetting } from "@/db/settings";
import type { ID, Reminder } from "@/db/types";
import { applyQuietHours, nextOccurrence } from "@/features/reminders/schedule";

export const vitaminDAutoKey = (babyId: ID) => `vitamind:${babyId}`;

export function findVitaminDReminder(reminders: Reminder[] | undefined, babyId: ID): Reminder | undefined {
  const key = vitaminDAutoKey(babyId);
  return reminders?.find((r) => !r.deletedAt && r.autoKey === key);
}

/** Creates, enables, or disables the baby's daily 9:00 AM Vitamin D reminder. */
export async function setVitaminDReminder(babyId: ID, enabled: boolean, title: string): Promise<void> {
  const key = vitaminDAutoKey(babyId);
  const existing = await db.reminders
    .where("babyId")
    .equals(babyId)
    .filter((r) => !r.deletedAt && r.autoKey === key)
    .first();

  const now = Date.now();
  const schedule = { type: "daily" as const, times: ["09:00"] };
  const quiet = await getSetting("quietHours");

  let nextFireAt: number | undefined;
  if (enabled) {
    const next = nextOccurrence(schedule, now);
    nextFireAt = next !== undefined && quiet ? applyQuietHours(next, quiet) : next;
  }

  if (existing) {
    await db.reminders.update(existing.id, {
      title,
      enabled,
      nextFireAt,
      notifiedFor: undefined,
      updatedAt: now,
    });
    return;
  }

  if (!enabled) return;

  await db.reminders.add({
    id: ulid(),
    babyId,
    kind: "vitamin",
    title,
    schedule,
    enabled: true,
    respectQuietHours: true,
    nextFireAt,
    autoKey: key,
    createdAt: now,
    updatedAt: now,
    deviceId: await deviceId(),
  });
}
