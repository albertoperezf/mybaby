"use client";

import { Bell, Check, EyeOff, Sun } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useApp } from "@/components/app-context";
import { Button, Sheet, Switch, useToast } from "@/components/ui";
import { useLatestMedication, useReminders } from "@/db/hooks";
import { addMedication, softDelete, updateBaby } from "@/db/repo";
import type { Medication } from "@/db/types";
import { CareRow, WeekStrip } from "@/features/home/care-row";
import { formatDose, translateMedUnit } from "@/features/medications/logic";
import { useLocale, useT } from "@/i18n";
import { trackFeature } from "@/lib/telemetry";
import { deviceTz, formatClock } from "@/lib/time";
import { defaultVitaminDDose, isVitaminD, vitaminDWeek } from "./logic";
import { findVitaminDReminder, setVitaminDReminder } from "./reminder";

/** Daily Vitamin D in the Daily care card: one tap to give, everything else in the details sheet. */
export function VitaminDRow({ medications, now }: { medications: Medication[]; now: number }) {
  const { baby, settings } = useApp();
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const reminders = useReminders();
  const [details, setDetails] = useState(false);
  const tz = deviceTz();

  const week = useMemo(
    () => vitaminDWeek(medications, { tz, dayStartHour: settings.dayStartHour, now }),
    [medications, tz, settings.dayStartHour, now],
  );
  const dosePref = useMemo(() => defaultVitaminDDose(medications), [medications]);
  const latestDose = useLatestMedication(baby.id, isVitaminD);
  const giving = useRef(false);

  const preferred = latestDose ? { dose: latestDose.dose, unit: latestDose.unit } : dosePref;
  const doseText = formatDose(preferred.dose, translateMedUnit(preferred.unit, t));
  const reminder = findVitaminDReminder(reminders, baby.id);
  const reminderOn = Boolean(reminder?.enabled);
  const status = week.todayMed ? t("vitD.givenAt", { at: formatClock(week.todayMed.at, locale) }) : t("vitD.notGiven");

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
    await softDelete("medications", [week.todayMed.id]);
    toast.show({ message: t("common.deleted") });
  }

  async function hideCard() {
    const prev = baby.vitaminD;
    setDetails(false);
    await updateBaby(baby.id, { vitaminD: false });
    toast.show({
      message: t("vitD.hiddenToast"),
      actionLabel: t("common.undo"),
      onAction: () => updateBaby(baby.id, { vitaminD: prev }),
    });
  }

  return (
    <>
      <CareRow
        icon={week.todayMed ? <Check aria-hidden className="size-5 text-ok" strokeWidth={2.8} /> : <Sun aria-hidden className="size-5 text-feed" />}
        iconClass={week.todayMed ? "bg-growth-tint" : "bg-feed-tint"}
        title={t("vitD.title")}
        status={status}
        detailsLabel={t("care.details", { name: t("vitD.title") })}
        onDetails={() => setDetails(true)}
        action={
          week.todayMed ? (
            <Button
              variant="secondary"
              className="min-h-11 shrink-0 !rounded-full !border-growth/30 !bg-growth-tint !px-3.5 !text-sm !font-bold !text-growth-ink"
              onClick={undoToday}
              aria-label={`${t("vitD.done")} · ${t("common.undo")}`}
            >
              <Check aria-hidden className="size-4 text-ok" strokeWidth={3} />
              {t("vitD.done")}
            </Button>
          ) : (
            <Button variant="primary" className="min-h-11 shrink-0 !rounded-full !px-3.5 !text-sm" onClick={giveToday}>
              {t("vitD.giveNow", { dose: doseText })}
            </Button>
          )
        }
      />
      <Sheet open={details} onClose={() => setDetails(false)} title={t("vitD.title")}>
        <p className="text-sm text-muted">{status}</p>
        <WeekStrip
          days={week.days.map((d) => ({ key: d.key, start: d.start, done: d.given }))}
          locale={locale}
          doneClass="bg-growth-tint text-growth-ink ring-1 ring-growth/40"
        >
          <p>{t("vitD.weekSummary", { n: week.daysGiven })}</p>
          {week.streak >= 2 && <p className="text-growth-ink">{t("vitD.streak", { n: week.streak })}</p>}
        </WeekStrip>
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface2 p-3">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Bell aria-hidden className="size-4 text-muted" />
            {t("vitD.reminderLabel")}
          </p>
          <Switch
            checked={reminderOn}
            onChange={(next) => void setVitaminDReminder(baby.id, next, t("vitD.reminderTitle", { name: baby.name }))}
            label={t("vitD.reminderLabel")}
          />
        </div>
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-bold">{t("vitD.whyToggle")}</h3>
          <p className="text-sm leading-relaxed text-muted">{t("vitD.whyBody")}</p>
        </div>
        <Button variant="ghost" className="self-start" onClick={hideCard}>
          <EyeOff aria-hidden className="size-4" />
          {t("care.hideRow", { name: t("vitD.title") })}
        </Button>
      </Sheet>
    </>
  );
}
