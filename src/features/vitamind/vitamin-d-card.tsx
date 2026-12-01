"use client";

import clsx from "clsx";
import { Bell, Check, ChevronDown, ChevronUp, EyeOff, Sun } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useApp } from "@/components/app-context";
import { Button, Card, Expand, Switch, useToast } from "@/components/ui";
import { useLatestMedication, useReminders } from "@/db/hooks";
import { addMedication, softDelete, updateBaby } from "@/db/repo";
import type { Medication } from "@/db/types";
import { formatDose, translateMedUnit } from "@/features/medications/logic";
import { useLocale, useT } from "@/i18n";
import { trackFeature } from "@/lib/telemetry";
import { deviceTz, formatClock, toDateInput } from "@/lib/time";
import { defaultVitaminDDose, isVitaminD, shouldShowVitaminD, vitaminDWeek } from "./logic";
import { findVitaminDReminder, setVitaminDReminder } from "./reminder";

export function VitaminDCard({ medications, now }: { medications: Medication[]; now: number }) {
  const { baby, settings } = useApp();
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const reminders = useReminders();
  const [showWhy, setShowWhy] = useState(false);

  const todayIso = toDateInput(now);
  const visible = shouldShowVitaminD(baby, todayIso);
  const tz = deviceTz();

  const week = useMemo(
    () => vitaminDWeek(medications, { tz, dayStartHour: settings.dayStartHour, now }),
    [medications, tz, settings.dayStartHour, now],
  );
  const dosePref = useMemo(() => defaultVitaminDDose(medications), [medications]);
  const latestDose = useLatestMedication(baby.id, isVitaminD);
  const giving = useRef(false);

  if (!visible) return null;

  const preferred = latestDose ? { dose: latestDose.dose, unit: latestDose.unit } : dosePref;
  const doseText = formatDose(preferred.dose, translateMedUnit(preferred.unit, t));
  const reminder = findVitaminDReminder(reminders, baby.id);
  const reminderOn = Boolean(reminder?.enabled);

  const weekdayFormatter = new Intl.DateTimeFormat(locale, { weekday: "narrow" });

  async function giveToday() {
    if (giving.current) return;
    giving.current = true;
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // Ignore on unsupported browsers.
      }
    }
    const row = await addMedication(baby.id, {
      name: t("med.preset.vitD"),
      dose: preferred.dose,
      unit: preferred.unit,
    }).finally(() => {
      giving.current = false;
    });
    trackFeature("vitamin_d_logged");
    toast.show({
      message: t("vitD.logged", { dose: doseText }),
      actionLabel: t("common.undo"),
      onAction: () => softDelete("medications", [row.id]),
    });
  }

  async function undoToday() {
    if (!week.todayMed) return;
    const id = week.todayMed.id;
    await softDelete("medications", [id]);
    toast.show({ message: t("common.deleted") });
  }

  async function toggleReminder(next: boolean) {
    await setVitaminDReminder(baby.id, next, t("vitD.reminderTitle", { name: baby.name }));
  }

  async function hideCard() {
    const prev = baby.vitaminD;
    await updateBaby(baby.id, { vitaminD: false });
    toast.show({
      message: t("vitD.hiddenToast"),
      actionLabel: t("common.undo"),
      onAction: () => updateBaby(baby.id, { vitaminD: prev }),
    });
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={clsx(
              "grid size-11 shrink-0 place-items-center rounded-full",
              week.todayMed ? "bg-growth-tint text-growth-ink" : "bg-feed-tint text-feed-ink",
            )}
          >
            {week.todayMed ? <Check aria-hidden className="size-5 text-ok" strokeWidth={2.8} /> : <Sun aria-hidden className="size-5 text-feed" />}
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold leading-tight">{t("vitD.title")}</h2>
            <p className="text-sm text-muted">
              {week.todayMed
                ? t("vitD.givenAt", { at: formatClock(week.todayMed.at, locale) })
                : t("vitD.notGiven")}
            </p>
          </div>
        </div>

        {week.todayMed ? (
          <Button
            variant="secondary"
            className="shrink-0 !rounded-full !border-growth/30 !bg-growth-tint !px-4 !text-sm !font-bold !text-growth-ink"
            onClick={undoToday}
            aria-label={`${t("vitD.done")} · ${t("common.undo")}`}
          >
            <Check aria-hidden className="size-4 text-ok" strokeWidth={3} />
            {t("vitD.done")}
          </Button>
        ) : (
          <Button variant="primary" className="shrink-0 !rounded-full !px-4 !text-sm" onClick={giveToday}>
            <Sun aria-hidden className="size-4" />
            {t("vitD.giveNow", { dose: doseText })}
          </Button>
        )}
      </div>

      {/* 7-day consistency strip */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 rounded-2xl bg-surface2 px-3 py-2.5">
        <div className="flex items-center gap-1.5 sm:gap-2" aria-hidden>
          {week.days.map((d, idx) => {
            const isToday = idx === week.days.length - 1;
            const dayLetter = weekdayFormatter.format(new Date(d.start));
            return (
              <div key={d.key} className="flex flex-col items-center gap-1">
                <span
                  className={clsx(
                    "grid size-7 place-items-center rounded-full text-xs font-extrabold transition",
                    d.given
                      ? "bg-growth-tint text-growth-ink ring-1 ring-growth/40"
                      : isToday
                        ? "border-2 border-dashed border-primary/60 bg-surface text-muted"
                        : "bg-surface text-muted",
                  )}
                >
                  {d.given ? <Check aria-hidden className="size-3.5 text-ok" strokeWidth={3} /> : dayLetter}
                </span>
              </div>
            );
          })}
        </div>
        <div className="ml-auto whitespace-nowrap text-right text-xs font-bold text-muted">
          <p>{t("vitD.weekSummary", { n: week.daysGiven })}</p>
          {week.streak >= 2 && <p className="text-growth-ink">{t("vitD.streak", { n: week.streak })}</p>}
        </div>
      </div>

      {/* Reminder toggle + Why Vitamin D? + Hide */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-2">
          <Bell aria-hidden className="size-4 text-muted" />
          <span className="text-xs font-semibold text-muted">{t("vitD.reminderLabel")}</span>
          <Switch checked={reminderOn} onChange={toggleReminder} label={t("vitD.reminderLabel")} />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-expanded={showWhy}
            onClick={() => setShowWhy((v) => !v)}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-xs font-bold text-primary hover:bg-surface2"
          >
            {t("vitD.whyToggle")}
            {showWhy ? <ChevronUp aria-hidden className="size-3.5" /> : <ChevronDown aria-hidden className="size-3.5" />}
          </button>
          <button
            type="button"
            onClick={hideCard}
            aria-label={t("vitD.hide")}
            className="grid size-11 place-items-center rounded-xl text-muted hover:bg-surface2 hover:text-fg"
          >
            <EyeOff aria-hidden className="size-4" />
          </button>
        </div>
      </div>

      {showWhy && (
        <Expand>
          <p className="rounded-2xl bg-surface2 p-3 text-xs leading-relaxed text-muted">{t("vitD.whyBody")}</p>
        </Expand>
      )}
    </Card>
  );
}
