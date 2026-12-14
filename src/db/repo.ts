import { ulid } from "ulid";
import { db } from "./schema";
import { deviceId, getSetting, setSetting } from "./settings";
import type { Baby, Bath, Diaper, DiaperType, DoctorVisit, Feeding, ID, Measurement, Medication, Sleep, VisitQuestion } from "./types";
import { deviceTz } from "@/lib/time";
import { nextVersion } from "@/lib/clock";

export const BABY_COLORS = ["#e07a5f", "#f2a65a", "#81b29a", "#8e7dbe", "#e56b9a", "#4fa3b8"];
export const BABY_AVATARS = ["🐣", "🧸", "🌙", "⭐", "🐻", "🦊", "🐰", "🌼"];
export const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

export async function stamp() {
  const now = Date.now();
  return { createdAt: now, updatedAt: nextVersion(now), deviceId: await deviceId() };
}

// ---- babies ----------------------------------------------------------------

export type BabyInput = Pick<Baby, "name" | "birthDate" | "sex" | "bloodType" | "gestationalWeeks" | "birthWeightG" | "avatar"> & {
  color?: string;
};

export async function addBaby(input: BabyInput): Promise<Baby> {
  const count = await db.babies.count();
  const baby: Baby = {
    id: ulid(),
    ...input,
    color: input.color ?? BABY_COLORS[count % BABY_COLORS.length],
    ...(await stamp()),
  };
  await db.babies.add(baby);
  if (!(await getSetting("activeBabyId"))) await setSetting("activeBabyId", baby.id);
  return baby;
}

export async function updateBaby(
  id: ID,
  input: Partial<BabyInput> & Pick<Partial<Baby>, "vaccineSchedule" | "vitaminD">,
): Promise<void> {
  await db.babies.update(id, { ...input, updatedAt: nextVersion() });
}

export async function setBabyArchived(id: ID, archived: boolean): Promise<void> {
  await db.babies.update(id, { archivedAt: archived ? Date.now() : undefined, updatedAt: nextVersion() });
}

/** Permanently removes a baby and every record that belongs to them. */
export async function deleteBabyForever(id: ID): Promise<void> {
  await db.transaction(
    "rw",
    [db.babies, db.feedings, db.diapers, db.measurements, db.sleeps, db.medications, db.vaccines, db.visits, db.milestones, db.baths, db.reminders, db.settings, db.shares, db.syncKnown],
    async () => {
      for (const table of [db.feedings, db.diapers, db.measurements, db.sleeps, db.medications, db.vaccines, db.visits, db.milestones, db.baths, db.syncKnown]) {
        await table.where("babyId").equals(id).delete();
      }
      await db.shares.delete(id);
      await db.reminders.where("babyId").equals(id).delete();
      await db.babies.delete(id);
      if ((await getSetting("activeBabyId")) === id) {
        const next = (await db.babies.toArray()).find((b) => !b.archivedAt && !b.deletedAt);
        await setSetting("activeBabyId", next?.id ?? null);
      }
    },
  );
}

// ---- feedings --------------------------------------------------------------

export interface FeedingInput {
  at: number;
  kind?: Feeding["kind"];
  amountMl?: number;
  enteredUnit?: "oz" | "ml";
  milk?: Feeding["milk"];
  side?: Feeding["side"];
  durationSec?: number;
  note?: string;
  food?: string;
  firstTime?: boolean;
  reaction?: Feeding["reaction"];
}

/** Logs the same feeding for one or more babies (twins). Returns created ids for undo. */
export async function addFeedings(babyIds: ID[], input: FeedingInput): Promise<Feeding[]> {
  const base = await stamp();
  const rows: Feeding[] = babyIds.map((babyId) => ({
    id: ulid(),
    babyId,
    kind: input.kind ?? "bottle",
    tz: deviceTz(),
    ...input,
    ...base,
  }));
  await db.feedings.bulkAdd(rows);
  return rows;
}

export async function updateFeeding(
  id: ID,
  patch: Partial<Pick<Feeding, "at" | "kind" | "amountMl" | "enteredUnit" | "milk" | "side" | "durationSec" | "note" | "food" | "firstTime" | "reaction">>,
) {
  await db.feedings.update(id, { ...patch, updatedAt: nextVersion() });
}

// ---- sleeps ----------------------------------------------------------------

export async function startSleep(babyId: ID, startedAt = Date.now(), note?: string): Promise<Sleep> {
  const row: Sleep = { id: ulid(), babyId, startedAt, tz: deviceTz(), note, ...(await stamp()) };
  await db.sleeps.add(row);
  return row;
}

export async function stopSleep(id: ID, endedAt = Date.now(), note?: string): Promise<void> {
  const patch: Partial<Sleep> = { endedAt, updatedAt: nextVersion() };
  if (note !== undefined) patch.note = note;
  await db.sleeps.update(id, patch);
}

export async function addSleeps(babyIds: ID[], input: { startedAt: number; endedAt?: number; note?: string }): Promise<Sleep[]> {
  const base = await stamp();
  const rows: Sleep[] = babyIds.map((babyId) => ({
    id: ulid(),
    babyId,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    tz: deviceTz(),
    note: input.note,
    ...base,
  }));
  await db.sleeps.bulkAdd(rows);
  return rows;
}

export async function updateSleep(id: ID, patch: Partial<Pick<Sleep, "startedAt" | "endedAt" | "note">>): Promise<void> {
  await db.sleeps.update(id, { ...patch, updatedAt: nextVersion() });
}

// ---- diapers ---------------------------------------------------------------

export type DiaperDetails = Partial<Pick<Diaper, "color" | "consistency" | "rash">>;

export async function addDiapers(babyIds: ID[], type: DiaperType, at = Date.now(), note?: string, details: DiaperDetails = {}): Promise<Diaper[]> {
  const base = await stamp();
  const rows: Diaper[] = babyIds.map((babyId) => ({ id: ulid(), babyId, type, at, tz: deviceTz(), note, ...details, ...base }));
  await db.diapers.bulkAdd(rows);
  return rows;
}

export async function updateDiaper(id: ID, patch: Partial<Pick<Diaper, "at" | "type" | "note" | "color" | "consistency" | "rash">>): Promise<void> {
  await db.diapers.update(id, { ...patch, updatedAt: nextVersion() });
}

// ---- baths -----------------------------------------------------------------

export type BathInput = Pick<Bath, "at" | "type" | "durationMin" | "hairWashed" | "products" | "skin" | "mood" | "note">;

export async function addBaths(babyIds: ID[], input: BathInput): Promise<Bath[]> {
  const base = await stamp();
  const rows: Bath[] = babyIds.map((babyId) => ({ id: ulid(), babyId, tz: deviceTz(), ...input, ...base }));
  await db.baths.bulkAdd(rows);
  return rows;
}

export async function updateBath(id: ID, patch: Partial<BathInput>): Promise<void> {
  await db.baths.update(id, { ...patch, updatedAt: nextVersion() });
}

// ---- measurements ----------------------------------------------------------

export type MeasurementInput = Pick<Measurement, "measuredOn" | "weightG" | "lengthMm" | "headMm" | "source" | "note">;

export async function addMeasurement(babyId: ID, input: MeasurementInput): Promise<Measurement> {
  const row: Measurement = { id: ulid(), babyId, ...input, ...(await stamp()) };
  await db.measurements.add(row);
  return row;
}

export async function updateMeasurement(id: ID, input: MeasurementInput): Promise<void> {
  await db.measurements.update(id, { ...input, updatedAt: nextVersion() });
}

// ---- medications -----------------------------------------------------------

export interface MedicationInput {
  name: string;
  dose: number;
  unit: string;
  at?: number;
  reminderId?: ID;
  note?: string;
}

export async function addMedication(babyId: ID, input: MedicationInput): Promise<Medication> {
  const row: Medication = {
    id: ulid(),
    babyId,
    name: input.name.trim(),
    dose: input.dose,
    unit: input.unit.trim(),
    at: input.at ?? Date.now(),
    tz: deviceTz(),
    reminderId: input.reminderId,
    note: input.note?.trim() || undefined,
    ...(await stamp()),
  };
  await db.medications.add(row);
  return row;
}

export async function updateMedication(
  id: ID,
  patch: Partial<Pick<Medication, "name" | "dose" | "unit" | "at" | "note">>,
): Promise<void> {
  const next: Partial<Medication> = { ...patch, updatedAt: nextVersion() };
  if (patch.name !== undefined) next.name = patch.name.trim();
  if (patch.unit !== undefined) next.unit = patch.unit.trim();
  if (patch.note !== undefined) next.note = patch.note.trim() || undefined;
  await db.medications.update(id, next);
}

// ---- doctor visits ---------------------------------------------------------

export interface VisitInput {
  visitedOn: string;
  reason: string;
  provider?: string;
  questions?: VisitQuestion[];
  summary?: string;
  followUpOn?: string;
  reminderId?: ID;
}

export async function addVisit(babyId: ID, input: VisitInput): Promise<DoctorVisit> {
  const row: DoctorVisit = {
    id: ulid(),
    babyId,
    visitedOn: input.visitedOn,
    reason: input.reason.trim(),
    provider: input.provider?.trim() || undefined,
    questions: (input.questions ?? []).map((q) => ({ ...q, text: q.text.trim() })).filter((q) => q.text.length > 0),
    summary: input.summary?.trim() || undefined,
    followUpOn: input.followUpOn || undefined,
    reminderId: input.reminderId,
    ...(await stamp()),
  };
  await db.visits.add(row);
  return row;
}

export async function updateVisit(id: ID, patch: Partial<VisitInput>): Promise<void> {
  const next: Partial<DoctorVisit> = { updatedAt: nextVersion() };
  if (patch.visitedOn !== undefined) next.visitedOn = patch.visitedOn;
  if (patch.reason !== undefined) next.reason = patch.reason.trim();
  if (patch.provider !== undefined) next.provider = patch.provider.trim() || undefined;
  if (patch.questions !== undefined) {
    next.questions = patch.questions.map((q) => ({ ...q, text: q.text.trim() })).filter((q) => q.text.length > 0);
  }
  if (patch.summary !== undefined) next.summary = patch.summary.trim() || undefined;
  if (patch.followUpOn !== undefined) next.followUpOn = patch.followUpOn || undefined;
  if (patch.reminderId !== undefined) next.reminderId = patch.reminderId;
  await db.visits.update(id, next);
}

export async function toggleVisitQuestion(visitId: ID, questionId: string): Promise<void> {
  const visit = await db.visits.get(visitId);
  if (!visit) return;
  const questions = visit.questions.map((q) => (q.id === questionId ? { ...q, done: !q.done } : q));
  await db.visits.update(visitId, { questions, updatedAt: nextVersion() });
}

// ---- generic soft delete / undo -------------------------------------------

type SoftTable = "feedings" | "diapers" | "measurements" | "sleeps" | "medications" | "visits" | "baths";

export async function softDelete(table: SoftTable, ids: ID[]): Promise<void> {
  const now = Date.now();
  const updatedAt = nextVersion(now);
  await db.table(table).bulkUpdate(ids.map((id) => ({ key: id, changes: { deletedAt: now, updatedAt } })));
}

export async function restore(table: SoftTable, ids: ID[]): Promise<void> {
  const updatedAt = nextVersion();
  await db.table(table).bulkUpdate(ids.map((id) => ({ key: id, changes: { deletedAt: undefined, updatedAt } })));
}
