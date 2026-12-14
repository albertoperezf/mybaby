"use client";

import Dexie from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { db } from "./schema";
import type { Baby, Bath, Diaper, DoctorVisit, Feeding, ID, Measurement, Medication, Milestone, Reminder, Sleep, Vaccine } from "./types";
import { isMilkFeeding } from "./types";

const FOREVER = Number.MAX_SAFE_INTEGER;

export function useBabies(includeArchived = false): Baby[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.babies.toArray();
    return all
      .filter((b) => !b.deletedAt && (includeArchived || !b.archivedAt))
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [includeArchived]);
}

/** Feedings for a baby since `since` (epoch ms), newest first. Pass a stable `since`. */
export function useFeedings(babyId: ID | null | undefined, since = 0): Feeding[] | undefined {
  return useLiveQuery(
    async () =>
      babyId
        ? (
            await db.feedings
              .where("[babyId+at]")
              .between([babyId, since], [babyId, FOREVER])
              .filter((f) => !f.deletedAt)
              .toArray()
          ).reverse()
        : [],
    [babyId, since],
  );
}

export function useDiapers(babyId: ID | null | undefined, since = 0): Diaper[] | undefined {
  return useLiveQuery(
    async () =>
      babyId
        ? (
            await db.diapers
              .where("[babyId+at]")
              .between([babyId, since], [babyId, FOREVER])
              .filter((d) => !d.deletedAt)
              .toArray()
          ).reverse()
        : [],
    [babyId, since],
  );
}

export function useLastFeeding(babyId: ID | null | undefined): Feeding | null | undefined {
  return useLiveQuery(async () => {
    if (!babyId) return null;
    const last = await db.feedings
      .where("[babyId+at]")
      .between([babyId, Dexie.minKey], [babyId, Dexie.maxKey])
      .filter((f) => !f.deletedAt && isMilkFeeding(f))
      .last();
    return last ?? null;
  }, [babyId]);
}

export function useLastDiaper(babyId: ID | null | undefined): Diaper | null | undefined {
  return useLiveQuery(async () => {
    if (!babyId) return null;
    const last = await db.diapers
      .where("[babyId+at]")
      .between([babyId, Dexie.minKey], [babyId, Dexie.maxKey])
      .filter((d) => !d.deletedAt)
      .last();
    return last ?? null;
  }, [babyId]);
}

export function useBaths(babyId: ID | null | undefined, since = 0): Bath[] | undefined {
  return useLiveQuery(
    async () =>
      babyId
        ? (
            await db.baths
              .where("[babyId+at]")
              .between([babyId, since], [babyId, FOREVER])
              .filter((b) => !b.deletedAt)
              .toArray()
          ).reverse()
        : [],
    [babyId, since],
  );
}

export function useLastBath(babyId: ID | null | undefined): Bath | null | undefined {
  return useLiveQuery(async () => {
    if (!babyId) return null;
    const last = await db.baths
      .where("[babyId+at]")
      .between([babyId, Dexie.minKey], [babyId, Dexie.maxKey])
      .filter((b) => !b.deletedAt)
      .last();
    return last ?? null;
  }, [babyId]);
}

/** Most recent medication matching `match` across the baby's whole history (not just the recent window). */
export function useLatestMedication(babyId: ID | null | undefined, match: (m: Medication) => boolean): Medication | null | undefined {
  return useLiveQuery(async () => {
    if (!babyId) return null;
    const latest = await db.medications
      .where("[babyId+at]")
      .between([babyId, Dexie.minKey], [babyId, Dexie.maxKey])
      .reverse()
      .filter((m) => !m.deletedAt && match(m))
      .first();
    return latest ?? null;
    // `match` must be a stable module-level function, so only the baby is a dependency.
  }, [babyId]);
}

/** Solid-food entries for a baby, newest first. */
export function useSolids(babyId: ID | null | undefined): Feeding[] | undefined {
  return useLiveQuery(async () => {
    if (!babyId) return [];
    const rows = await db.feedings
      .where("[babyId+at]")
      .between([babyId, Dexie.minKey], [babyId, Dexie.maxKey])
      .filter((f) => !f.deletedAt && f.kind === "solid")
      .toArray();
    return rows.reverse();
  }, [babyId]);
}

/** Side of the most recent breastfeed, for the "start on the other side" hint. */
export function useLastBreastSide(babyId: ID | null | undefined): Feeding["side"] | null | undefined {
  return useLiveQuery(async () => {
    if (!babyId) return null;
    const last = await db.feedings
      .where("[babyId+at]")
      .between([babyId, Dexie.minKey], [babyId, Dexie.maxKey])
      .reverse()
      .filter((f) => !f.deletedAt && f.kind === "breast")
      .first();
    return last?.side ?? null;
  }, [babyId]);
}

/** Most recent finished sleep (its end is when the baby woke up). */
export function useLastSleepEnd(babyId: ID | null | undefined): (Sleep & { endedAt: number }) | null | undefined {
  return useLiveQuery(async () => {
    if (!babyId) return null;
    const last = await db.sleeps
      .where("[babyId+startedAt]")
      .between([babyId, Dexie.minKey], [babyId, Dexie.maxKey])
      .reverse()
      .filter((s) => !s.deletedAt && s.endedAt !== undefined)
      .first();
    return last ? (last as Sleep & { endedAt: number }) : null;
  }, [babyId]);
}

/** Most recent bottle amount, used for the "last used" quick-add preset. */
export function useLastAmount(babyId: ID | null | undefined): { amountMl: number } | null | undefined {
  return useLiveQuery(async () => {
    if (!babyId) return null;
    const last = await db.feedings
      .where("[babyId+at]")
      .between([babyId, Dexie.minKey], [babyId, Dexie.maxKey])
      .filter((f) => !f.deletedAt && f.kind === "bottle" && f.amountMl !== undefined)
      .last();
    return last?.amountMl !== undefined ? { amountMl: last.amountMl } : null;
  }, [babyId]);
}

/** Recent bottle amounts (newest first), used to populate smart quick-add presets. */
export function useRecentAmounts(babyId: ID | null | undefined, limit = 30): number[] | undefined {
  return useLiveQuery(async () => {
    if (!babyId) return [];
    const rows = await db.feedings
      .where("[babyId+at]")
      .between([babyId, Dexie.minKey], [babyId, Dexie.maxKey])
      .reverse()
      .filter((f) => !f.deletedAt && f.kind === "bottle" && f.amountMl !== undefined && f.amountMl > 0)
      .limit(limit)
      .toArray();
    return rows.map((r) => r.amountMl as number);
  }, [babyId, limit]);
}

export function useSleeps(babyId: ID | null | undefined, since = 0): Sleep[] | undefined {
  return useLiveQuery(
    async () => {
      if (!babyId) return [];
      const rows = await db.sleeps
        .where("[babyId+startedAt]")
        .between([babyId, Math.max(0, since - 24 * 60 * 60 * 1000)], [babyId, FOREVER])
        .filter((s) => !s.deletedAt && (s.endedAt === undefined || s.endedAt >= since || s.startedAt >= since))
        .toArray();
      return rows.reverse();
    },
    [babyId, since],
  );
}

export function useActiveSleep(babyId: ID | null | undefined): Sleep | null | undefined {
  return useLiveQuery(async () => {
    if (!babyId) return null;
    const rows = await db.sleeps
      .where("babyId")
      .equals(babyId)
      .filter((s) => !s.deletedAt && s.endedAt === undefined)
      .toArray();
    rows.sort((a, b) => b.startedAt - a.startedAt);
    return rows[0] ?? null;
  }, [babyId]);
}

export function useMeasurements(babyId: ID | null | undefined): Measurement[] | undefined {
  return useLiveQuery(
    async () =>
      babyId
        ? (await db.measurements.where("babyId").equals(babyId).filter((m) => !m.deletedAt).toArray()).sort((a, b) =>
            a.measuredOn.localeCompare(b.measuredOn),
          )
        : [],
    [babyId],
  );
}

export function useVaccines(babyId: ID | null | undefined): Vaccine[] | undefined {
  return useLiveQuery(
    async () => (babyId ? await db.vaccines.where("babyId").equals(babyId).filter((v) => !v.deletedAt).toArray() : []),
    [babyId],
  );
}

export function useVisits(babyId: ID | null | undefined): DoctorVisit[] | undefined {
  return useLiveQuery(
    async () =>
      babyId
        ? (await db.visits.where("babyId").equals(babyId).filter((v) => !v.deletedAt).toArray()).sort(
            (a, b) => b.visitedOn.localeCompare(a.visitedOn) || b.createdAt - a.createdAt,
          )
        : [],
    [babyId],
  );
}

export function useMilestones(babyId: ID | null | undefined): Milestone[] | undefined {
  return useLiveQuery(
    async () => (babyId ? await db.milestones.where("babyId").equals(babyId).filter((m) => !m.deletedAt).toArray() : []),
    [babyId],
  );
}

export function useMedications(babyId: ID | null | undefined, since = 0): Medication[] | undefined {
  return useLiveQuery(
    async () =>
      babyId
        ? (
            await db.medications
              .where("[babyId+at]")
              .between([babyId, since], [babyId, FOREVER])
              .filter((m) => !m.deletedAt)
              .toArray()
          ).reverse()
        : [],
    [babyId, since],
  );
}

/** True when at least one non-deleted log entry exists strictly before `before` (epoch ms). */
export function useHasOlderLogs(babyId: ID | null | undefined, before: number): boolean | undefined {
  return useLiveQuery(async () => {
    if (!babyId || before <= 0) return false;
    const [feed, diaper, sleep, med, bath] = await Promise.all([
      db.feedings
        .where("[babyId+at]")
        .between([babyId, 0], [babyId, before], true, false)
        .filter((f) => !f.deletedAt)
        .first(),
      db.diapers
        .where("[babyId+at]")
        .between([babyId, 0], [babyId, before], true, false)
        .filter((d) => !d.deletedAt)
        .first(),
      db.sleeps
        .where("[babyId+startedAt]")
        .between([babyId, 0], [babyId, before], true, false)
        .filter((s) => !s.deletedAt && s.endedAt !== undefined && s.endedAt < before)
        .first(),
      db.medications
        .where("[babyId+at]")
        .between([babyId, 0], [babyId, before], true, false)
        .filter((m) => !m.deletedAt)
        .first(),
      db.baths
        .where("[babyId+at]")
        .between([babyId, 0], [babyId, before], true, false)
        .filter((b) => !b.deletedAt)
        .first(),
    ]);
    return Boolean(feed || diaper || sleep || med || bath);
  }, [babyId, before]);
}

export function useReminders(): Reminder[] | undefined {
  return useLiveQuery(async () => (await db.reminders.toArray()).filter((r) => !r.deletedAt), []);
}

/** Counts of records, used for backup nudges. */
export function useEntryCount(): number | undefined {
  return useLiveQuery(
    async () =>
      (await db.feedings.count()) +
      (await db.diapers.count()) +
      (await db.measurements.count()) +
      (await db.sleeps.count()) +
      (await db.medications.count()) +
      (await db.visits.count()) +
      (await db.milestones.count()) +
      (await db.baths.count()),
    [],
  );
}

export function useActiveBaby(babies: Baby[] | undefined, activeId: ID | null | undefined): Baby | undefined {
  return useMemo(() => babies?.find((b) => b.id === activeId) ?? babies?.[0], [babies, activeId]);
}
