import { z } from "zod";
import { EXPORT_SCHEMA_VERSION } from "@/db/schema";
import { BATH_MOODS, BATH_PRODUCTS, BATH_SKIN, BATH_TYPES } from "@/db/types";

// The production CSP forbids eval; skip zod's JIT (and its eval probe, which logs a CSP violation).
z.config({ jitless: true });

const id = z.string().min(1).max(64);
const ts = z.number().int().nonnegative();
/** A real calendar date: "2026-02-31" is rejected rather than silently rolled into March. */
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const [y, m, d] = s.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  });
const tz = z.string().min(1).max(64);
const note = z.string().max(2000).optional();

const record = {
  createdAt: ts,
  updatedAt: ts,
  deletedAt: ts.optional(),
  deviceId: z.string().max(64).optional(),
};
const owned = { id, babyId: id, ...record };

export const babySchema = z.object({
  id,
  name: z.string().min(1).max(80),
  birthDate: isoDate,
  sex: z.enum(["female", "male"]).optional(),
  bloodType: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]).optional(),
  gestationalWeeks: z.number().min(20).max(45).optional(),
  birthWeightG: z.number().positive().max(10000).optional(),
  color: z.string().max(20),
  avatar: z.string().max(16).optional(),
  vaccineSchedule: z.enum(["us", "es", "none"]).optional(),
  vitaminD: z.boolean().optional(),
  archivedAt: ts.optional(),
  ...record,
});

export const feedingSchema = z.object({
  ...owned,
  kind: z.enum(["bottle", "breast", "pump", "solid"]),
  at: ts,
  tz,
  amountMl: z.number().nonnegative().max(2000).optional(),
  enteredUnit: z.enum(["oz", "ml"]).optional(),
  milk: z.enum(["formula", "breastmilk", "mixed"]).optional(),
  side: z.enum(["left", "right", "both"]).optional(),
  durationSec: z.number().nonnegative().optional(),
  note,
  food: z.string().max(80).optional(),
  firstTime: z.boolean().optional(),
  reaction: z.enum(["none", "mild", "concerning"]).optional(),
});

export const diaperSchema = z.object({
  ...owned,
  at: ts,
  tz,
  type: z.enum(["wet", "dirty", "both", "dry"]),
  note,
  color: z.enum(["yellow", "green", "brown", "black", "red", "white"]).optional(),
  consistency: z.enum(["runny", "soft", "formed", "hard"]).optional(),
  rash: z.boolean().optional(),
});

export const bathSchema = z.object({
  ...owned,
  at: ts,
  tz,
  type: z.enum(BATH_TYPES),
  durationMin: z.number().int().positive().max(120).optional(),
  hairWashed: z.boolean().optional(),
  products: z.array(z.enum(BATH_PRODUCTS)).max(BATH_PRODUCTS.length).optional(),
  skin: z.array(z.enum(BATH_SKIN)).max(BATH_SKIN.length).optional(),
  mood: z.enum(BATH_MOODS).optional(),
  note,
});

export const measurementSchema = z.object({
  ...owned,
  measuredOn: isoDate,
  weightG: z.number().positive().max(100000).optional(),
  lengthMm: z.number().positive().max(2000).optional(),
  headMm: z.number().positive().max(1000).optional(),
  source: z.enum(["doctor", "home"]),
  note,
});

export const sleepSchema = z.object({ ...owned, startedAt: ts, endedAt: ts.optional(), tz, note });

export const medicationSchema = z.object({
  ...owned,
  name: z.string().min(1).max(120),
  dose: z.number().nonnegative().max(10_000),
  unit: z.string().max(20),
  at: ts,
  tz,
  reminderId: id.optional(),
  note,
});

export const vaccineSchema = z.object({
  ...owned,
  code: z.string().max(60),
  vaccine: z.string().max(40).optional(),
  dose: z.number().int().min(1).max(20).optional(),
  scheduleId: z.enum(["us", "es", "custom"]).optional(),
  name: z.string().max(120),
  dueOn: isoDate.optional(),
  windowFrom: isoDate.optional(),
  windowTo: isoDate.optional(),
  afterCode: z.string().max(60).optional(),
  minGapDays: z.number().int().min(0).max(2000).optional(),
  optional: z.boolean().optional(),
  givenOn: isoDate.optional(),
  skippedOn: isoDate.optional(),
  lot: z.string().max(60).optional(),
  provider: z.string().max(120).optional(),
  note,
});

export const visitQuestionSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().min(1).max(300),
  done: z.boolean(),
});

export const visitSchema = z.object({
  ...owned,
  visitedOn: isoDate,
  reason: z.string().min(1).max(160),
  provider: z.string().max(120).optional(),
  questions: z.array(visitQuestionSchema).max(50).default([]),
  summary: z.string().max(4000).optional(),
  followUpOn: isoDate.optional(),
  reminderId: id.optional(),
});

export const milestoneSchema = z.object({
  ...owned,
  code: z.string().min(1).max(60),
  achievedOn: isoDate.optional(),
  note,
});

const hm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const scheduleSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("once"), at: ts }),
  z.object({ type: z.literal("interval"), everyMin: z.number().int().positive().max(7 * 24 * 60) }),
  z.object({ type: z.literal("daily"), times: z.array(hm).max(24) }),
  z.object({ type: z.literal("weekly"), days: z.array(z.number().int().min(0).max(6)).max(7), times: z.array(hm).max(24) }),
]);

export const reminderSchema = z.object({
  id,
  babyId: id.optional(),
  kind: z.enum(["feeding-interval", "medication", "vitamin", "appointment", "vaccine", "bath", "custom"]),
  title: z.string().max(200),
  schedule: scheduleSchema,
  enabled: z.boolean(),
  respectQuietHours: z.boolean(),
  nextFireAt: ts.optional(),
  notifiedFor: ts.optional(),
  lastDismissedAt: ts.optional(),
  autoKey: z.string().max(120).optional(),
  ...record,
});

export const exportedSettingsSchema = z
  .object({
    locale: z.enum(["en", "es"]),
    theme: z.enum(["system", "light", "dark", "night"]),
    volumeUnit: z.enum(["oz", "ml"]),
    measureUnit: z.enum(["imperial", "metric"]),
    defaultIntervalMin: z.number().int().positive(),
    quietHours: z.object({ enabled: z.boolean(), start: hm, end: hm }),
    dayStartHour: z.number().int().min(0).max(23),
    showBreastPump: z.boolean(),
    showTimers: z.boolean(),
    showToday: z.boolean(),
    showBathCard: z.boolean(),
    defaultMilk: z.enum(["", "formula", "breastmilk", "mixed"]),
    defaultBathType: z.enum(["", ...BATH_TYPES]),
  })
  .partial();

export const dataSchema = z.object({
  babies: z.array(babySchema).default([]),
  feedings: z.array(feedingSchema).default([]),
  diapers: z.array(diaperSchema).default([]),
  measurements: z.array(measurementSchema).default([]),
  sleeps: z.array(sleepSchema).default([]),
  medications: z.array(medicationSchema).default([]),
  vaccines: z.array(vaccineSchema).default([]),
  visits: z.array(visitSchema).default([]),
  milestones: z.array(milestoneSchema).default([]),
  baths: z.array(bathSchema).default([]),
  reminders: z.array(reminderSchema).default([]),
});

export const backupSchema = z.object({
  app: z.literal("mybaby"),
  schemaVersion: z.number().int().min(1).max(EXPORT_SCHEMA_VERSION),
  exportedAt: ts,
  settings: exportedSettingsSchema.optional(),
  data: dataSchema,
});

export type BackupFile = z.infer<typeof backupSchema>;
export type BackupData = z.infer<typeof dataSchema>;
