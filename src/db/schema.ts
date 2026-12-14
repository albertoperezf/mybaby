import Dexie, { type Table } from "dexie";
import type {
  Baby,
  Bath,
  Diaper,
  DoctorVisit,
  Feeding,
  Measurement,
  Medication,
  Milestone,
  Reminder,
  SettingRow,
  Share,
  Sleep,
  SyncKnown,
  Vaccine,
} from "./types";

export class AppDB extends Dexie {
  babies!: Table<Baby, string>;
  feedings!: Table<Feeding, string>;
  diapers!: Table<Diaper, string>;
  measurements!: Table<Measurement, string>;
  sleeps!: Table<Sleep, string>;
  medications!: Table<Medication, string>;
  vaccines!: Table<Vaccine, string>;
  visits!: Table<DoctorVisit, string>;
  milestones!: Table<Milestone, string>;
  baths!: Table<Bath, string>;
  reminders!: Table<Reminder, string>;
  settings!: Table<SettingRow, string>;
  shares!: Table<Share, string>;
  syncKnown!: Table<SyncKnown, string>;

  constructor(name = "mybaby") {
    super(name);
    // Add new versions below; never edit a shipped version. Indexes only, not fields.
    this.version(1).stores({
      babies: "id, archivedAt",
      feedings: "id, babyId, [babyId+at], updatedAt",
      diapers: "id, babyId, [babyId+at], updatedAt",
      measurements: "id, babyId, [babyId+measuredOn], updatedAt",
      sleeps: "id, babyId, [babyId+startedAt], updatedAt",
      medications: "id, babyId, [babyId+at], updatedAt",
      vaccines: "id, babyId, [babyId+dueOn], updatedAt",
      reminders: "id, babyId, nextFireAt, enabled",
      settings: "key",
    });
    this.version(2).stores({
      visits: "id, babyId, [babyId+visitedOn], updatedAt",
    });
    this.version(3).stores({
      milestones: "id, babyId, [babyId+code], updatedAt",
    });
    this.version(4).stores({
      shares: "babyId",
      syncKnown: "key, babyId",
    });
    this.version(5).stores({
      baths: "id, babyId, [babyId+at], updatedAt",
    });
  }
}

// Constructing is safe during SSR; nothing opens until the first query runs in the browser.
export const db = new AppDB();

/** Bump when the exported JSON shape changes. */
export const EXPORT_SCHEMA_VERSION = 4;
