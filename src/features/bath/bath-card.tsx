"use client";

import clsx from "clsx";
import { Bath as BathIcon, Check, ChevronDown, ChevronUp, EyeOff, SlidersHorizontal } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/app-context";
import { Button, Card, Expand, useToast } from "@/components/ui";
import { useLastBath } from "@/db/hooks";
import { setSetting } from "@/db/settings";
import type { Bath } from "@/db/types";
import { useLogging } from "@/features/feeding/use-logging";
import { useLocale, useT } from "@/i18n";
import { trackFeature } from "@/lib/telemetry";
import { deviceTz, formatClock, formatElapsedLong, toDateInput } from "@/lib/time";
import { ageInDays } from "@/lib/who";
import { bathDetails, bathWeek, defaultBathType } from "./logic";

/** Home card: one-tap bath logging, the last bath, and this week's baths. */
export function BathCard({ baths, now }: { baths: Bath[]; now: number }) {
  const { baby, settings, openQuickLog } = useApp();
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const { logBath } = useLogging();
  const last = useLastBath(baby.id);
  const [showWhy, setShowWhy] = useState(false);
  const logging = useRef(false);
  const titleId = useId();
  const tz = deviceTz();

  const week = useMemo(() => bathWeek(baths, { tz, dayStartHour: settings.dayStartHour, now }), [baths, tz, settings.dayStartHour, now]);

  if (!settings.showBathCard || last === undefined) return null;

  const today = week.days[week.days.length - 1];
  const bathedToday = today.count > 0 && last !== null && last.at >= today.start;
  const status = !last
    ? t("bath.none")
    : bathedToday
      ? t("bath.today", { at: formatClock(last.at, locale) })
      : t("bath.lastAgo", { x: formatElapsedLong(now - last.at) });
  const weekdayFormatter = new Intl.DateTimeFormat(locale, { weekday: "narrow" });

  async function logNow() {
    if (logging.current) return;
    logging.current = true;
    try {
      const type = defaultBathType(ageInDays(baby.birthDate, toDateInput(Date.now())), last?.type, settings.defaultBathType);
      await logBath([baby.id], { at: Date.now(), type });
      trackFeature("bath_logged");
    } finally {
      logging.current = false;
    }
  }

  async function hideCard() {
    await setSetting("showBathCard", false);
    toast.show({ message: t("bath.hiddenToast"), actionLabel: t("common.undo"), onAction: () => setSetting("showBathCard", true) });
  }

  return (
    <Card role="region" aria-labelledby={titleId} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className={clsx("grid size-11 shrink-0 place-items-center rounded-full", bathedToday ? "bg-growth-tint" : "bg-bath-tint")}>
            {bathedToday ? <Check aria-hidden className="size-5 text-ok" strokeWidth={2.8} /> : <BathIcon aria-hidden className="size-5 text-bath" />}
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-extrabold leading-tight">{t("bath.title")}</h2>
            <p className="text-sm text-muted">{status}</p>
            {last && <p className="text-xs text-muted">{bathDetails(last, t)}</p>}
          </div>
        </div>
        <Button variant={bathedToday ? "secondary" : "primary"} className="shrink-0 !rounded-full !px-4 !text-sm" onClick={logNow}>
          <BathIcon aria-hidden className="size-4" />
          {t("bath.logNow")}
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 rounded-2xl bg-surface2 px-3 py-2.5">
        <div className="flex items-center gap-1.5 sm:gap-2" aria-hidden>
          {week.days.map((d, idx) => {
            const isToday = idx === week.days.length - 1;
            return (
              <span
                key={d.key}
                className={clsx(
                  "grid size-7 place-items-center rounded-full text-xs font-extrabold",
                  d.count > 0
                    ? "bg-bath-tint text-bath-ink ring-1 ring-bath/40"
                    : isToday
                      ? "border-2 border-dashed border-primary/60 bg-surface text-muted"
                      : "bg-surface text-muted",
                )}
              >
                {d.count > 0 ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : weekdayFormatter.format(new Date(d.start))}
              </span>
            );
          })}
        </div>
        <p className="ml-auto whitespace-nowrap text-xs font-bold text-muted">{t("bath.weekSummary", { n: week.total })}</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => openQuickLog({ tab: "bath" })}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-xs font-bold text-primary hover:bg-surface2"
        >
          <SlidersHorizontal aria-hidden className="size-3.5" />
          {t("bath.addDetails")}
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-expanded={showWhy}
            onClick={() => setShowWhy((v) => !v)}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-xs font-bold text-primary hover:bg-surface2"
          >
            {t("bath.whyToggle")}
            {showWhy ? <ChevronUp aria-hidden className="size-3.5" /> : <ChevronDown aria-hidden className="size-3.5" />}
          </button>
          <button
            type="button"
            onClick={hideCard}
            aria-label={t("bath.hide")}
            className="grid size-11 place-items-center rounded-xl text-muted hover:bg-surface2 hover:text-fg"
          >
            <EyeOff aria-hidden className="size-4" />
          </button>
        </div>
      </div>

      {showWhy && (
        <Expand>
          <p className="rounded-2xl bg-surface2 p-3 text-xs leading-relaxed text-muted">{t("bath.whyBody")}</p>
        </Expand>
      )}
    </Card>
  );
}
