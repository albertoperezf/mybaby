import { ulid } from "ulid";
import { db } from "@/db/schema";
import { stamp } from "@/db/repo";
import type { ID, Milestone } from "@/db/types";
import { nextVersion } from "@/lib/clock";
import { toDateInput } from "@/lib/time";

async function findByCode(babyId: ID, code: string): Promise<Milestone | undefined> {
  return db.milestones
    .where("[babyId+code]")
    .equals([babyId, code])
    .filter((m) => !m.deletedAt)
    .first();
}

/** Toggles a milestone achieved/unachieved for a baby; returns the resulting state. */
export async function toggleMilestone(babyId: ID, code: string, achievedOn = toDateInput(Date.now())): Promise<{ achieved: boolean; id: ID }> {
  const existing = await findByCode(babyId, code);
  if (existing) {
    const nextAchieved = existing.achievedOn ? undefined : achievedOn;
    await db.milestones.update(existing.id, { achievedOn: nextAchieved, updatedAt: nextVersion() });
    return { achieved: Boolean(nextAchieved), id: existing.id };
  }
  const row: Milestone = {
    id: ulid(),
    babyId,
    code,
    achievedOn,
    ...(await stamp()),
  };
  await db.milestones.add(row);
  return { achieved: true, id: row.id };
}

export async function saveMilestoneDetails(
  babyId: ID,
  code: string,
  patch: { achievedOn?: string; note?: string },
): Promise<ID> {
  const existing = await findByCode(babyId, code);
  const note = patch.note?.trim() || undefined;
  const achievedOn = patch.achievedOn || undefined;
  if (existing) {
    await db.milestones.update(existing.id, { achievedOn, note, updatedAt: nextVersion() });
    return existing.id;
  }
  const row: Milestone = {
    id: ulid(),
    babyId,
    code,
    achievedOn,
    note,
    ...(await stamp()),
  };
  await db.milestones.add(row);
  return row.id;
}
