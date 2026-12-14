// Canonical units everywhere: ml, grams, millimetres, epoch milliseconds (UTC).
export type ID = string; // ULID

export interface Base {
  id: ID;
  babyId: ID;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number; // tombstone: needed for undo, import merge and future sync
  deviceId?: string;
}

export type Sex = "female" | "male";
export type BloodType = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-";

export interface Baby {
  id: ID;
  name: string;
  birthDate: string; // YYYY-MM-DD
  sex?: Sex; // only used to choose WHO curves
  bloodType?: BloodType;
  gestationalWeeks?: number; // < 37 enables corrected age
  birthWeightG?: number;
  color: string;
  avatar?: string; // a single emoji
  vaccineSchedule?: VaccineScheduleId | "none";
  /** Override daily Vitamin D card visibility on Home (undefined = auto for babies under 12 months). */
  vitaminD?: boolean;
  archivedAt?: number;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
  deviceId?: string;
}

export type FeedingKind = "bottle" | "breast" | "pump" | "solid";
export type MilkType = "formula" | "breastmilk" | "mixed";
export type SolidReaction = "none" | "mild" | "concerning";

/** Baby milk feedings (bottle or breast). Pumping and solid food don't reset the feed timer or count as milk intake. */
export const isMilkFeeding = (f: { kind: FeedingKind }) => f.kind === "bottle" || f.kind === "breast";

export interface Feeding extends Base {
  kind: FeedingKind;
  at: number;
  tz: string; // IANA zone at the time of logging
  amountMl?: number;
  enteredUnit?: "oz" | "ml";
  milk?: MilkType;
  side?: "left" | "right" | "both";
  durationSec?: number;
  note?: string;
  /** Solid food only. */
  food?: string;
  firstTime?: boolean;
  reaction?: SolidReaction;
}

export type DiaperType = "wet" | "dirty" | "both" | "dry";
export type StoolColor = "yellow" | "green" | "brown" | "black" | "red" | "white";
export type StoolConsistency = "runny" | "soft" | "formed" | "hard";

export interface Diaper extends Base {
  at: number;
  tz: string;
  type: DiaperType;
  note?: string;
  color?: StoolColor;
  consistency?: StoolConsistency;
  rash?: boolean;
}

export interface Measurement extends Base {
  measuredOn: string; // YYYY-MM-DD
  weightG?: number;
  lengthMm?: number;
  headMm?: number;
  source: "doctor" | "home";
  note?: string;
}

export interface Sleep extends Base {
  startedAt: number;
  endedAt?: number;
  tz: string;
  note?: string;
}

export const BATH_TYPES = ["tub", "sponge", "topTail", "shower"] as const;
export type BathType = (typeof BATH_TYPES)[number];
export const BATH_PRODUCTS = ["soap", "shampoo", "lotion", "oil"] as const;
export type BathProduct = (typeof BATH_PRODUCTS)[number];
export const BATH_SKIN = ["dry", "rash", "cradleCap", "cord"] as const;
export type BathSkin = (typeof BATH_SKIN)[number];
export const BATH_MOODS = ["calm", "happy", "fussy"] as const;
export type BathMood = (typeof BATH_MOODS)[number];

export interface Bath extends Base {
  at: number;
  tz: string;
  type: BathType;
  durationMin?: number;
  hairWashed?: boolean;
  products?: BathProduct[];
  /** Skin observations; none means it looked fine. */
  skin?: BathSkin[];
  mood?: BathMood;
  note?: string;
}

export interface Medication extends Base {
  name: string;
  dose: number;
  unit: string;
  at: number;
  tz: string;
  reminderId?: ID;
  note?: string;
}

export interface VisitQuestion {
  id: string;
  text: string;
  done: boolean;
}

export interface DoctorVisit extends Base {
  visitedOn: string; // YYYY-MM-DD
  reason: string;
  provider?: string;
  questions: VisitQuestion[];
  summary?: string;
  followUpOn?: string; // YYYY-MM-DD
  reminderId?: ID;
}

export interface Milestone extends Base {
  /** Stable CDC milestone key, e.g. "m4-soc-1". */
  code: string;
  achievedOn?: string; // YYYY-MM-DD
  note?: string;
}

export interface Vaccine extends Base {
  /** Stable dose key from the schedule, e.g. "dtap-3"; random for custom entries. */
  code: string;
  /** Vaccine key used to look up names and descriptions; empty for custom entries. */
  vaccine?: string;
  dose?: number;
  scheduleId?: VaccineScheduleId | "custom";
  name: string;
  dueOn?: string; // scheduled/appointment date, editable
  windowFrom?: string; // recommended range from the schedule
  windowTo?: string;
  /** Earliest allowed date is this many days after the previous dose (`afterCode`). */
  afterCode?: string;
  minGapDays?: number;
  optional?: boolean; // "if your brand needs it", seasonal or shared-decision doses
  givenOn?: string;
  skippedOn?: string;
  lot?: string;
  provider?: string;
  note?: string;
}

export type VaccineScheduleId = "us" | "es";

export type Schedule =
  | { type: "once"; at: number }
  | { type: "interval"; everyMin: number }
  | { type: "daily"; times: string[] } // "HH:mm", device-local
  | { type: "weekly"; days: number[]; times: string[] }; // days: 0 = Sunday

export type ReminderKind = "feeding-interval" | "medication" | "vitamin" | "appointment" | "vaccine" | "bath" | "custom";

export interface Reminder {
  id: ID;
  babyId?: ID;
  kind: ReminderKind;
  title: string;
  schedule: Schedule;
  enabled: boolean;
  respectQuietHours: boolean;
  nextFireAt?: number; // when it should next alert; past + not dismissed = due
  notifiedFor?: number; // nextFireAt value an OS notification was already shown for
  lastDismissedAt?: number;
  /** Set on reminders the app manages itself (e.g. vaccine visits), so they can be updated in place. */
  autoKey?: string;
  /** Device-local: scheduled Web Push deliveries for this reminder (never exported). */
  pushJobs?: { at: number; id: string }[];
  pushEndpoint?: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
  deviceId?: string;
}

export interface QuietHours {
  enabled: boolean;
  start: string; // "HH:mm"
  end: string;
}

export type ThemeSetting = "system" | "light" | "dark" | "night";
export type Locale = "en" | "es";
export type HomeTracker = "feed" | "diaper" | "nap" | "bath";
export type HeroLayout = "rings" | "compact";
export type HomeSection = "timers" | "oneTap" | "care" | "today";

export interface SettingsValues {
  deviceId: string;
  locale: Locale;
  theme: ThemeSetting;
  volumeUnit: "oz" | "ml";
  measureUnit: "imperial" | "metric";
  defaultIntervalMin: number;
  quietHours: QuietHours;
  dayStartHour: number;
  activeBabyId: ID | null;
  disclaimerAcceptedAt: number | null;
  lastBackupAt: number | null;
  installHintDismissedAt: number | null;
  backupNudgeSnoozedAt: number | null;
  pushEnabled: boolean;
  nightAuto: boolean;
  vaccineReminders: boolean;
  showBreastPump: boolean;
  /** The Timers card on Home; a running timer still shows so it can be stopped. */
  showTimers: boolean;
  /** Timers shown in the Home hero (1 to 3, per device). */
  homeTrackers: HomeTracker[];
  heroLayout: HeroLayout;
  diaperIntervalMin: number;
  /** Awake window before the next nap, in minutes; 0 = typical window for the baby's age. */
  napWindowMin: number;
  /** Days between baths the bath tracker counts toward. */
  bathIntervalDays: number;
  showBathCard: boolean;
  /** The "Today" strip of entries on Home. */
  showToday: boolean;
  /** Order of the Home sections below the trackers. */
  homeOrder: HomeSection[];
  /** Milk type new bottle feeds start with; "" = none. */
  defaultMilk: MilkType | "";
  /** Bath type new baths start with; "" = automatic (sponge for newborns, then the last one used). */
  defaultBathType: BathType | "";
}

export type SettingKey = keyof SettingsValues;

/** A baby shared with a partner through an end-to-end-encrypted relay room. Never exported in backups. */
export interface Share {
  babyId: ID;
  /** Root secret from the invite link; every key is derived from it. */
  secret: string;
  /** Last relay sequence number applied locally. */
  cursor: number;
  state: "ok" | "offline" | "error" | "ended";
  createdAt: number;
  lastSyncAt?: number;
}

/** The row version last exchanged with the relay, so unchanged rows are not pushed again. */
export interface SyncKnown {
  key: string; // `${table}:${id}`
  babyId: ID;
  updatedAt: number;
}

export interface SettingRow {
  key: SettingKey;
  value: unknown;
}

export const DATA_TABLES = [
  "babies",
  "feedings",
  "diapers",
  "measurements",
  "sleeps",
  "medications",
  "vaccines",
  "visits",
  "milestones",
  "baths",
  "reminders",
] as const;
export type DataTableName = (typeof DATA_TABLES)[number];
