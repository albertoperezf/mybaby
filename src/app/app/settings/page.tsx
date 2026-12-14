"use client";

import clsx from "clsx";
import { Archive, ChevronDown, ChevronUp, Download, FileSpreadsheet, HardDriveDownload, Lock, MessageSquare, Pencil, Plus, Share2, ShieldCheck, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useApp } from "@/components/app-context";
import { Button, Card, PageTitle, Segmented, SectionTitle, Field, Switch, inputClass, useToast } from "@/components/ui";
import { BabyAvatar } from "@/components/baby-avatar";
import { useBabies, useMeasurements } from "@/db/hooks";
import { addBaby, deleteBabyForever, setBabyArchived, updateBaby } from "@/db/repo";
import { db } from "@/db/schema";
import { setSetting } from "@/db/settings";
import { BATH_TYPES, type Baby, type BathType, type MilkType } from "@/db/types";
import { BabySheet } from "@/features/babies/baby-form";
import { DecryptBackupSheet, ExportBackupSheet } from "@/features/backup/backup-sheets";
import { FeedbackSheet } from "@/features/feedback/feedback-sheet";
import { isEncryptedBackupText } from "@/features/backup/crypto";
import { SharingSection, useShares } from "@/features/sync/sharing-section";
import { ShortcutsSection } from "@/features/shortcuts/shortcuts-section";
import { moveSection, normalizeOrder } from "@/features/home/sections";
import { normalizeTrackers } from "@/features/home/trackers";
import { TrackersEditor } from "@/features/home/trackers-editor";
import { rebaseForBaby } from "@/features/vaccines/repo";
import { shouldShowVitaminD } from "@/features/vitamind/logic";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { readStorageStatus, requestPersistence, type StorageStatus } from "@/lib/pwa";
import { formatDayTime, toDateInput } from "@/lib/time";
import { formatLength, formatWeight } from "@/lib/units";

const bytes = (n?: number) => (n === undefined ? "-" : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

/** Latest recorded weight, length and head circumference for a baby (each from its most recent entry). */
function BabyMeasureSummary({ babyId, unit }: { babyId: string; unit: "imperial" | "metric" }) {
  const t = useT();
  const measurements = useMeasurements(babyId);
  if (!measurements || measurements.length === 0) return null;
  const latest = <K extends "weightG" | "lengthMm" | "headMm">(key: K) => [...measurements].reverse().find((m) => m[key] !== undefined)?.[key];
  const weight = latest("weightG");
  const length = latest("lengthMm");
  const head = latest("headMm");
  const parts = [
    weight !== undefined && `${t("growth.weight")}: ${formatWeight(weight, unit)}`,
    length !== undefined && `${t("growth.length")}: ${formatLength(length, unit)}`,
    head !== undefined && `${t("growth.head")}: ${formatLength(head, unit)}`,
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return <p className="mt-0.5 text-xs text-muted">{parts.join(" · ")}</p>;
}

type CsvKind = "feedings" | "diapers" | "measurements" | "vaccines" | "sleeps" | "medications" | "visits" | "milestones" | "baths";
const CSV_EXPORTS: [CsvKind, MessageKey][] = [
  ["feedings", "stats.feedings"],
  ["diapers", "stats.diapers"],
  ["sleeps", "timer.sleep"],
  ["baths", "bath.plural"],
  ["measurements", "nav.growth"],
  ["vaccines", "nav.vaccines"],
  ["medications", "nav.meds"],
  ["visits", "nav.visits"],
  ["milestones", "nav.milestones"],
];

/** Collapsible accordion card on mobile (< lg); always expanded regular card on desktop. */
/** A labelled on/off setting with a one-line explanation. */
function ToggleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface2 p-3">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

function MobileAccordionCard({
  id,
  title,
  summary,
  subtitle,
  defaultOpen = false,
  gapClass = "gap-4",
  children,
}: {
  id?: string;
  title: string;
  summary?: string;
  subtitle?: string;
  defaultOpen?: boolean;
  gapClass?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card id={id} className="flex flex-col">
      {/* Mobile accordion trigger */}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="-m-4 flex min-h-14 items-center justify-between gap-3 rounded-[1.75rem] p-4 text-left lg:hidden"
      >
        <div className="min-w-0">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{title}</h2>
          {!open && summary && <p className="mt-0.5 truncate text-sm font-medium text-fg">{summary}</p>}
        </div>
        <ChevronDown
          aria-hidden
          className={clsx("size-5 shrink-0 text-muted transition-transform duration-200", open && "rotate-180")}
        />
      </button>

      {/* Desktop always-visible heading */}
      <div className="hidden lg:block">
        <SectionTitle>{title}</SectionTitle>
      </div>

      {/* Single shared subtitle (e.g. Last backup) so it's visible collapsed on mobile and always on desktop without duplicating DOM */}
      {subtitle && <p className="mt-2 text-sm text-muted lg:mt-0">{subtitle}</p>}

      {/* Content: toggled on mobile, always shown on desktop */}
      <div className={clsx(open ? "mt-4 animate-expand" : "hidden lg:block", "lg:mt-2")}>
        <div className={clsx("@container flex flex-col", gapClass)}>{children}</div>
      </div>
    </Card>
  );
}

export default function SettingsPage() {
  const { settings, baby } = useApp();
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const allBabies = useBabies(true);
  const shares = useShares();
  // Archiving or deleting the only active baby would drop the app back to onboarding with the data hidden.
  const isLastActive = (b: Baby) => !b.archivedAt && (allBabies ?? []).filter((x) => !x.archivedAt).length <= 1;

  async function removeBaby(b: Baby) {
    if (isLastActive(b)) {
      toast.show({ message: t("settings.archiveLast") });
      return;
    }
    if (!window.confirm(t("settings.deleteBabyConfirm", { name: b.name }))) return;
    if (shares?.some((s) => s.babyId === b.id)) {
      // Best effort: end the shared room too, so the partner stops syncing with a baby that no longer exists here.
      const { sync } = await import("@/features/sync/runtime");
      await sync.stopSharing(b.id).catch(() => undefined);
    }
    await deleteBabyForever(b.id);
  }
  const [babySheet, setBabySheet] = useState<{ open: boolean; editing?: Baby }>({ open: false });
  const [exportSheet, setExportSheet] = useState<"encrypt" | "share" | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [pendingEncrypted, setPendingEncrypted] = useState<string | null>(null);
  const [storage, setStorage] = useState<StorageStatus>({ persisted: null });
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [todayIso] = useState(() => toDateInput(Date.now()));
  const [openBackupByDefault] = useState(() => typeof window !== "undefined" && window.location.hash === "#backup");
  const fileRef = useRef<HTMLInputElement>(null);
  const vitDVisible = shouldShowVitaminD(baby, todayIso);
  const themeLabel =
    settings.theme === "system"
      ? t("settings.themeSystem")
      : settings.theme === "light"
        ? t("settings.themeLight")
        : settings.theme === "dark"
          ? t("settings.themeDark")
          : t("settings.themeNight");
  const measureLabel = settings.measureUnit === "imperial" ? "lb/in" : "kg/cm";
  const homeOrder = normalizeOrder(settings.homeOrder);
  const prefSummary = `${settings.locale === "es" ? "Español" : "English"} · ${themeLabel} · ${settings.volumeUnit} · ${measureLabel}`;
  const homeSummary = t("settings.homeSummary", {
    layout: settings.heroLayout === "compact" ? t("tracker.layoutCompact") : t("tracker.layoutRings"),
    trackers: normalizeTrackers(settings.homeTrackers)
      .map((id) => t(`tracker.${id}`))
      .join(", "),
  });
  const backupSummary = settings.lastBackupAt
    ? t("settings.lastBackup", { at: formatDayTime(settings.lastBackupAt, locale) })
    : t("settings.neverBackedUp");

  useEffect(() => {
    void readStorageStatus().then(setStorage);
  }, []);

  async function exportJson() {
    const [{ backupJson, backupFilename, markBackedUp }, { saveFile }] = await Promise.all([
      import("@/features/backup/export"),
      import("@/features/backup/save-file"),
    ]);
    const result = await saveFile(backupFilename("json"), await backupJson(), "application/json");
    if (result !== "cancelled") {
      await markBackedUp();
      toast.show({ message: t("backup.done") });
    }
  }

  async function exportCsv(kind: CsvKind) {
    const [{ buildCsv, backupFilename }, { saveFile }] = await Promise.all([
      import("@/features/backup/export"),
      import("@/features/backup/save-file"),
    ]);
    await saveFile(backupFilename("csv", `mybabylog-${kind}`), await buildCsv(kind), "text/csv");
  }

  async function runJsonImport(text: string) {
    try {
      const { importBackupText } = await import("@/features/backup/import");
      const r = await importBackupText(text, importMode, importMode === "replace");
      setImportMsg({ ok: true, text: t("backup.result", { added: r.added, updated: r.updated, skipped: r.skipped, invalid: r.invalid }) });
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      const key = code === "file-too-large" ? "backup.tooLarge" : code === "unknown-csv" ? "backup.unknownCsv" : "backup.badFile";
      setImportMsg({ ok: false, text: t(key) });
    }
  }

  async function importFile(file: File) {
    setImportMsg(null);
    if (importMode === "replace" && !window.confirm(t("backup.confirmReplace"))) return;
    try {
      const text = await file.text();
      const isCsv = file.name.toLowerCase().endsWith(".csv");
      if (isCsv) {
        const { importCsvText } = await import("@/features/backup/import");
        const r = await importCsvText(text, baby.id);
        setImportMsg({ ok: true, text: t("backup.result", { added: r.added, updated: r.updated, skipped: r.skipped, invalid: r.invalid }) });
        return;
      }
      if (isEncryptedBackupText(text)) {
        setPendingEncrypted(text);
        return;
      }
      await runJsonImport(text);
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      const key = code === "file-too-large" ? "backup.tooLarge" : code === "unknown-csv" ? "backup.unknownCsv" : "backup.badFile";
      setImportMsg({ ok: false, text: t(key) });
    }
  }

  async function persist() {
    await requestPersistence();
    setStorage(await readStorageStatus());
  }

  async function eraseAll() {
    if (!window.confirm(t("settings.eraseConfirm"))) return;
    db.close();
    await db.delete();
    localStorage.clear();
    const regs = await navigator.serviceWorker?.getRegistrations();
    await Promise.all((regs ?? []).map((r) => r.unregister()));
    // Full reload on purpose: the database was just deleted and in-memory state must reset.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/app";
  }

  return (
    <div>
      <PageTitle>{t("nav.settings")}</PageTitle>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3">
            <SectionTitle>{t("settings.babies")}</SectionTitle>
            <ul className="flex flex-col gap-2">
              {allBabies?.map((b) => (
                <li key={b.id} className="flex items-center gap-2 rounded-2xl bg-surface2 p-2 pl-4">
                  <BabyAvatar baby={b} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {b.name}
                      {b.bloodType && (
                        <span className="ml-2 inline-flex rounded-full bg-surface px-2 py-0.5 text-xs font-extrabold text-primary">
                          {b.bloodType}
                        </span>
                      )}
                      {b.archivedAt && <span className="ml-2 text-xs text-muted">{t("settings.archived")}</span>}
                    </p>
                    <BabyMeasureSummary babyId={b.id} unit={settings.measureUnit} />
                  </div>
                  <button type="button" aria-label={t("common.edit")} className="grid size-12 place-items-center rounded-full" onClick={() => setBabySheet({ open: true, editing: b })}>
                    <Pencil aria-hidden className="size-5" />
                  </button>
                  {(allBabies?.length ?? 0) > 1 && (
                    <button
                      type="button"
                      aria-label={`${b.archivedAt ? t("settings.unarchive") : t("settings.archive")}: ${b.name}`}
                      className="grid size-12 place-items-center rounded-full"
                      onClick={() => {
                        if (!b.archivedAt && isLastActive(b)) toast.show({ message: t("settings.archiveLast") });
                        else void setBabyArchived(b.id, !b.archivedAt);
                      }}
                    >
                      <Archive aria-hidden className="size-5" />
                    </button>
                  )}
                  {(allBabies?.length ?? 0) > 1 && (
                    <button
                      type="button"
                      aria-label={`${t("common.delete")}: ${b.name}`}
                      className="grid size-12 place-items-center rounded-full text-danger"
                      onClick={() => void removeBaby(b)}
                    >
                      <Trash2 aria-hidden className="size-5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <Button onClick={() => setBabySheet({ open: true })}>
              <Plus aria-hidden className="size-5" />
              {t("baby.add")}
            </Button>
          </Card>

          <MobileAccordionCard
            title={t("sharing.title")}
            summary={shares && shares.length > 0 ? t("sharing.summaryOn", { n: shares.length }) : t("sharing.summaryOff")}
          >
            <SharingSection />
          </MobileAccordionCard>

          <MobileAccordionCard title={t("shortcuts.title")} summary={t("shortcuts.summary")}>
            <ShortcutsSection />
          </MobileAccordionCard>

          <MobileAccordionCard title={t("settings.preferences")} summary={prefSummary} gapClass="gap-4">
            <Segmented
              label={t("settings.language")}
              value={settings.locale}
              onChange={(v) => setSetting("locale", v)}
              options={[
                { value: "en", label: "English" },
                { value: "es", label: "Español" },
              ]}
            />
            <Segmented
              label={t("settings.theme")}
              value={settings.theme}
              onChange={(v) => setSetting("theme", v)}
              options={[
                { value: "system", label: t("settings.themeSystem") },
                { value: "light", label: t("settings.themeLight") },
                { value: "dark", label: t("settings.themeDark") },
                { value: "night", label: t("settings.themeNight") },
              ]}
            />
            <p className="-mt-2 text-xs text-muted">{t("settings.nightHint")}</p>
            {settings.theme === "system" && (
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface2 p-3">
                <div>
                  <p className="text-sm font-semibold">{t("settings.nightAuto")}</p>
                  <p className="text-xs text-muted">{t("settings.nightAutoHint")}</p>
                </div>
                <Switch checked={settings.nightAuto} onChange={(v) => setSetting("nightAuto", v)} label={t("settings.nightAuto")} />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">{t("settings.volumeUnit")}</span>
                <Segmented
                  label={t("settings.volumeUnit")}
                  value={settings.volumeUnit}
                  onChange={(v) => setSetting("volumeUnit", v)}
                  options={[
                    { value: "oz", label: "oz" },
                    { value: "ml", label: "ml" },
                  ]}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">{t("settings.measureUnit")}</span>
                <Segmented
                  label={t("settings.measureUnit")}
                  value={settings.measureUnit}
                  onChange={(v) => setSetting("measureUnit", v)}
                  options={[
                    { value: "imperial", label: "lb/in" },
                    { value: "metric", label: "kg/cm" },
                  ]}
                />
              </div>
            </div>
            <Field label={t("settings.dayStart")} hint={t("settings.dayStartHint")}>
              {(id, hintId) => (
                <select
                  id={id}
                  aria-describedby={hintId}
                  className={inputClass}
                  value={settings.dayStartHour}
                  onChange={(e) => setSetting("dayStartHour", Number(e.target.value))}
                >
                  {[0, 3, 4, 5, 6, 7, 8].map((h) => (
                    <option key={h} value={h}>
                      {new Intl.DateTimeFormat(locale, { hour: "numeric" }).format(new Date(2024, 0, 1, h))}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <ToggleRow
              label={t("settings.showBreastPump")}
              hint={settings.showTimers ? t("settings.showBreastPumpHint") : t("settings.showBreastPumpHintNoTimers")}
              checked={settings.showBreastPump}
              onChange={(v) => void setSetting("showBreastPump", v)}
            />
            <Field label={t("settings.defaultMilk")} hint={t("settings.defaultMilkHint")}>
              {(id, hintId) => (
                <select
                  id={id}
                  aria-describedby={hintId}
                  className={inputClass}
                  value={settings.defaultMilk}
                  onChange={(e) => setSetting("defaultMilk", e.target.value as MilkType | "")}
                >
                  <option value="">{t("settings.notSet")}</option>
                  {(["formula", "breastmilk", "mixed"] as const).map((m) => (
                    <option key={m} value={m}>
                      {t(`quick.${m}`)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={t("settings.defaultBath")} hint={t("settings.defaultBathHint")}>
              {(id, hintId) => (
                <select
                  id={id}
                  aria-describedby={hintId}
                  className={inputClass}
                  value={settings.defaultBathType}
                  onChange={(e) => setSetting("defaultBathType", e.target.value as BathType | "")}
                >
                  <option value="">{t("settings.auto")}</option>
                  {BATH_TYPES.map((b) => (
                    <option key={b} value={b}>
                      {t(`bath.type.${b}`)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </MobileAccordionCard>

          <MobileAccordionCard title={t("settings.home")} summary={homeSummary} gapClass="gap-3">
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">{t("tracker.customizeTitle")}</h3>
              <TrackersEditor />
            </div>
            <h3 className="mt-2 text-sm font-semibold">{t("settings.homeSections")}</h3>
            <ToggleRow label={t("settings.showTimers")} hint={t("settings.showTimersHint")} checked={settings.showTimers} onChange={(v) => void setSetting("showTimers", v)} />
            <ToggleRow label={t("settings.showToday")} hint={t("settings.showTodayHint")} checked={settings.showToday} onChange={(v) => void setSetting("showToday", v)} />
            <ToggleRow label={t("bath.settingsLabel")} hint={t("bath.settingsHint")} checked={settings.showBathCard} onChange={(v) => void setSetting("showBathCard", v)} />
            <ToggleRow
              label={t("vitD.settingsLabel", { name: baby.name })}
              hint={t("vitD.settingsHint")}
              checked={vitDVisible}
              onChange={(v) => void updateBaby(baby.id, { vitaminD: v })}
            />
            <h3 className="mt-2 text-sm font-semibold">{t("settings.homeOrder")}</h3>
            <p className="-mt-2 text-xs text-muted">{t("settings.homeOrderHint")}</p>
            <ol className="flex flex-col gap-2">
              {homeOrder.map((id, i) => {
                const name = t(`home.section.${id}`);
                const move = (step: -1 | 1) => void setSetting("homeOrder", moveSection(homeOrder, id, step));
                return (
                  <li key={id} className="flex items-center gap-1 rounded-2xl bg-surface2 py-1 pl-3 pr-1">
                    <span className="flex-1 text-sm font-semibold">{name}</span>
                    <button
                      type="button"
                      aria-label={t("settings.moveUp", { name })}
                      aria-disabled={i === 0}
                      onClick={() => i > 0 && move(-1)}
                      className="grid size-11 place-items-center rounded-full aria-disabled:opacity-40"
                    >
                      <ChevronUp aria-hidden className="size-5" />
                    </button>
                    <button
                      type="button"
                      aria-label={t("settings.moveDown", { name })}
                      aria-disabled={i === homeOrder.length - 1}
                      onClick={() => i < homeOrder.length - 1 && move(1)}
                      className="grid size-11 place-items-center rounded-full aria-disabled:opacity-40"
                    >
                      <ChevronDown aria-hidden className="size-5" />
                    </button>
                  </li>
                );
              })}
            </ol>
          </MobileAccordionCard>
        </div>

        <div className="flex flex-col gap-4">
          <MobileAccordionCard
            id="backup"
            title={t("settings.backup")}
            defaultOpen={openBackupByDefault}
            gapClass="gap-3"
            subtitle={backupSummary}
          >
            <Button variant="primary" onClick={exportJson}>
              <Download aria-hidden className="size-5" />
              {t("backup.exportJson")}
            </Button>
            <div className="grid grid-cols-1 gap-2 @md:grid-cols-2">
              <Button className="px-4 text-sm" onClick={() => setExportSheet("encrypt")}>
                <Lock aria-hidden className="size-4" />
                {t("backup.exportEncrypted")}
              </Button>
              <Button className="px-4 text-sm" onClick={() => setExportSheet("share")}>
                <Share2 aria-hidden className="size-4" />
                {t("backup.shareCaregiver")}
              </Button>
            </div>
            <div role="group" aria-labelledby="csv-export-title" className="flex flex-col gap-2">
              <p id="csv-export-title" className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                <FileSpreadsheet aria-hidden className="size-4" />
                {t("backup.csvTitle")}
              </p>
              <div className="flex flex-wrap gap-2">
                {CSV_EXPORTS.map(([kind, label]) => (
                  <Button key={kind} className="min-h-11 whitespace-nowrap px-3.5 text-sm" onClick={() => exportCsv(kind)}>
                    {t(label)}
                  </Button>
                ))}
              </div>
            </div>

            <hr className="border-line" />
            <Segmented
              label={t("backup.importMode")}
              value={importMode}
              onChange={setImportMode}
              options={[
                { value: "merge", label: t("backup.merge") },
                { value: "replace", label: t("backup.replace") },
              ]}
            />
            <p className="text-xs text-muted">{importMode === "merge" ? t("backup.mergeHint") : t("backup.replaceHint")}</p>
            <input
              ref={fileRef}
              type="file"
              accept=".json,.csv,application/json,text/csv"
              className="sr-only"
              aria-label={t("backup.import")}
              tabIndex={-1}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importFile(f);
                e.target.value = "";
              }}
            />
            <Button onClick={() => fileRef.current?.click()}>
              <Upload aria-hidden className="size-5" />
              {t("backup.import")}
            </Button>
            {importMsg && (
              <p role="status" className={importMsg.ok ? "text-sm font-medium text-ok" : "text-sm font-medium text-danger"}>
                {importMsg.text}
              </p>
            )}
          </MobileAccordionCard>

          <Card className="flex flex-col gap-3">
            <SectionTitle>{t("settings.storage")}</SectionTitle>
            <p className="flex items-center gap-2 text-sm">
              <HardDriveDownload aria-hidden className="size-5 text-muted" />
              {storage.persisted ? t("settings.persistOn") : storage.persisted === false ? t("settings.persistOff") : t("settings.persistUnknown")}
            </p>
            <p className="text-xs text-muted">{t("settings.storageUsed", { used: bytes(storage.usage) })}</p>
            {storage.persisted === false && <Button onClick={persist}>{t("settings.requestPersist")}</Button>}
          </Card>

          <Card className="flex flex-col gap-3">
            <SectionTitle>{t("settings.about")}</SectionTitle>
            <p className="flex items-start gap-2 text-sm text-muted">
              <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
              {t("onboarding.disclaimer")}
            </p>
            <Link href="/privacy" className="inline-flex min-h-11 w-fit items-center text-sm font-medium text-primary underline">
              {t("settings.privacy")}
            </Link>
            <div className="flex flex-col gap-1.5">
              <Button onClick={() => setFeedbackOpen(true)}>
                <MessageSquare aria-hidden className="size-5" />
                {t("feedback.open")}
              </Button>
              <p className="text-xs text-muted">{t("feedback.openHint")}</p>
            </div>
            <Button variant="danger" onClick={eraseAll}>
              <Trash2 aria-hidden className="size-5" />
              {t("settings.erase")}
            </Button>
          </Card>
        </div>
      </div>

      <BabySheet
        open={babySheet.open}
        editing={babySheet.editing}
        onClose={() => setBabySheet({ open: false })}
        onSubmit={async (input) => {
          if (babySheet.editing) {
            await updateBaby(babySheet.editing.id, input);
            if (input.birthDate !== babySheet.editing.birthDate) await rebaseForBaby({ ...babySheet.editing, birthDate: input.birthDate });
          } else await addBaby(input);
        }}
      />

      <ExportBackupSheet
        open={exportSheet !== null}
        mode={exportSheet ?? "encrypt"}
        babies={(allBabies ?? []).filter((b) => !b.archivedAt)}
        onClose={() => setExportSheet(null)}
      />

      <DecryptBackupSheet
        open={pendingEncrypted !== null}
        envelopeText={pendingEncrypted}
        onClose={() => setPendingEncrypted(null)}
        onDecrypted={runJsonImport}
      />

      <FeedbackSheet open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}
