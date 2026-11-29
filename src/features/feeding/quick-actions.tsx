"use client";

import clsx from "clsx";
import { Check, ChevronRight, Plus, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BottleIcon, DiaperIcon, bottleFillLevel } from "@/components/activity-icons";
import { useApp } from "@/components/app-context";
import { Button, SectionTitle } from "@/components/ui";
import { useLastAmount } from "@/db/hooks";
import type { DiaperType } from "@/db/types";
import { useT, type MessageKey } from "@/i18n";
import { formatVolume, toMl, volumeNumber } from "@/lib/units";
import { useLogging } from "./use-logging";

const PRESETS = { oz: [2, 3, 4], ml: [60, 90, 120] } as const;
const PRESET_LEVELS = [0.28, 0.54, 0.82] as const;

/** One-tap feeding presets and diaper buttons for the home screen. */
export function QuickActions() {
  const { baby, settings, openQuickLog } = useApp();
  const t = useT();
  const unit = settings.volumeUnit;
  const last = useLastAmount(baby.id);
  const { logFeeding, logDiaper } = useLogging();
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  function flash(key: string) {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // Ignore on unsupported browsers.
      }
    }
    clearTimeout(timerRef.current);
    setConfirmed(key);
    timerRef.current = setTimeout(() => setConfirmed((cur) => (cur === key ? null : cur)), 850);
  }

  const lastValue = last ? volumeNumber(last.amountMl, unit) : null;
  const presetMl = PRESETS[unit].map((v) => toMl(v, unit));

  return (
    <div className="flex flex-col gap-5">
      <section aria-label={t("home.logFeed")}>
        <SectionTitle>{t("home.logFeed")}</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          {presetMl.map((ml, i) => {
            const key = `feed-${ml}`;
            const hit = confirmed === key;
            return (
              <Button
                key={ml}
                variant="feed"
                size="lg"
                className={clsx("gap-2.5 rounded-[1.75rem] text-2xl", hit && "animate-pop ring-2 ring-primary")}
                onClick={() => {
                  flash(key);
                  void logFeeding([baby.id], { at: Date.now(), amountMl: ml, enteredUnit: unit });
                }}
                aria-label={t("home.logAmount", { amount: formatVolume(ml, unit) })}
              >
                {hit ? (
                  <Check aria-hidden className="size-7 shrink-0 text-ok" strokeWidth={3} />
                ) : (
                  <BottleIcon level={PRESET_LEVELS[i]} className="size-7 shrink-0 text-feed" />
                )}
                {formatVolume(ml, unit)}
              </Button>
            );
          })}
          {last && lastValue !== null && !PRESETS[unit].some((p) => p === lastValue) ? (
            <Button
              size="lg"
              variant="primary"
              className={clsx("gap-2.5 rounded-[1.75rem]", confirmed === "feed-last" && "animate-pop ring-2 ring-fg/40")}
              onClick={() => {
                flash("feed-last");
                void logFeeding([baby.id], { at: Date.now(), amountMl: last.amountMl, enteredUnit: unit });
              }}
              aria-label={t("home.logLast", { amount: formatVolume(last.amountMl, unit) })}
            >
              {confirmed === "feed-last" ? (
                <Check aria-hidden className="size-7 shrink-0" strokeWidth={3} />
              ) : (
                <BottleIcon level={bottleFillLevel(last.amountMl)} className="size-7 shrink-0" />
              )}
              <span className="flex flex-col items-start leading-tight">
                <span className="text-xs font-semibold opacity-85">{t("quick.last")}</span>
                <span className="text-xl">{formatVolume(last.amountMl, unit)}</span>
              </span>
            </Button>
          ) : (
            <Button size="lg" variant="ghost" className="gap-2.5 rounded-[1.75rem] border-2 border-dashed border-line" onClick={() => openQuickLog({ tab: "feed" })}>
              <Plus aria-hidden className="size-6 shrink-0" />
              {t("home.other")}
            </Button>
          )}
        </div>
      </section>

      <section aria-label={t("home.logDiaper")}>
        <SectionTitle>{t("home.logDiaper")}</SectionTitle>
        <div className="grid grid-cols-3 gap-3">
          {(["wet", "dirty", "both"] as DiaperType[]).map((type) => {
            const key = `diaper-${type}`;
            const hit = confirmed === key;
            return (
              <Button
                key={type}
                variant="diaper"
                size="lg"
                className={clsx(
                  "gap-1.5 rounded-[1.75rem] !px-2 !text-sm sm:gap-2 sm:!px-4 sm:!text-base",
                  hit && "animate-pop ring-2 ring-primary",
                )}
                onClick={() => {
                  flash(key);
                  void logDiaper([baby.id], type);
                }}
              >
                {hit ? (
                  <Check aria-hidden className="size-4 shrink-0 text-ok sm:size-5" strokeWidth={3} />
                ) : (
                  <DiaperIcon type={type} className="size-4 shrink-0 text-diaper sm:size-5" />
                )}
                <span className="truncate">{t(`diaper.${type}` as MessageKey)}</span>
              </Button>
            );
          })}
        </div>
      </section>

      <Button
        variant="secondary"
        className="w-full justify-between rounded-2xl px-4 shadow-soft"
        onClick={() => openQuickLog({ tab: "feed" })}
      >
        <span className="inline-flex items-center gap-2.5">
          <SlidersHorizontal aria-hidden className="size-4 text-primary" />
          {t("home.moreOptions")}
        </span>
        <ChevronRight aria-hidden className="size-5 text-muted" />
      </Button>
    </div>
  );
}
