"use client";

import { Bath as BathIcon, Check, EyeOff, SlidersHorizontal } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useApp } from "@/components/app-context";
import { Button, Sheet, useToast } from "@/components/ui";
import { useLastBath } from "@/db/hooks";
import { setSetting } from "@/db/settings";
import type { Bath } from "@/db/types";
import { useLogging } from "@/features/feeding/use-logging";
import { CareRow, WeekStrip } from "@/features/home/care-row";
import { useLocale, useT } from "@/i18n";
import { trackFeature } from "@/lib/telemetry";
import { deviceTz, formatClock, formatElapsedLong, toDateInput } from "@/lib/time";
import { ageInDays } from "@/lib/who";
import { bathDetails, bathWeek, defaultBathType } from "./logic";

/** Baths in the Daily care card: one tap to log, the week and guidance in the details sheet. */
export function BathRow({ baths, now }: { baths: Bath[]; now: number }) {
  const { baby, settings, openQuickLog } = useApp();
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const { logBath } = useLogging();
  const last = useLastBath(baby.id);
  const [details, setDetails] = useState(false);
  const logging = useRef(false);
  const tz = deviceTz();

  const week = useMemo(() => bathWeek(baths, { tz, dayStartHour: settings.dayStartHour, now }), [baths, tz, settings.dayStartHour, now]);
  if (last === undefined) return null;

  const today = week.days[week.days.length - 1];
  const bathedToday = last !== null && last.at >= today.start && today.count > 0;
  const status = !last
    ? t("bath.none")
    : bathedToday
      ? t("bath.today", { at: formatClock(last.at, locale) })
      : t("bath.lastAgo", { x: formatElapsedLong(now - last.at) });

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

  async function hideRow() {
    setDetails(false);
    await setSetting("showBathCard", false);
    toast.show({ message: t("bath.hiddenToast"), actionLabel: t("common.undo"), onAction: () => setSetting("showBathCard", true) });
  }

  return (
    <>
      <CareRow
        icon={bathedToday ? <Check aria-hidden className="size-5 text-ok" strokeWidth={2.8} /> : <BathIcon aria-hidden className="size-5 text-bath" />}
        iconClass={bathedToday ? "bg-growth-tint" : "bg-bath-tint"}
        title={t("bath.title")}
        status={status}
        detailsLabel={t("care.details", { name: t("bath.title") })}
        onDetails={() => setDetails(true)}
        action={
          <Button variant={bathedToday ? "secondary" : "primary"} className="min-h-11 shrink-0 !rounded-full !px-3.5 !text-sm" onClick={logNow}>
            {t("bath.logNow")}
          </Button>
        }
      />
      <Sheet open={details} onClose={() => setDetails(false)} title={t("bath.title")}>
        <div>
          <p className="text-sm text-muted">{status}</p>
          {last && <p className="text-sm font-semibold">{bathDetails(last, t)}</p>}
        </div>
        <WeekStrip
          days={week.days.map((d) => ({ key: d.key, start: d.start, done: d.count > 0 }))}
          locale={locale}
          doneClass="bg-bath-tint text-bath-ink ring-1 ring-bath/40"
        >
          {t("bath.weekSummary", { n: week.total })}
        </WeekStrip>
        <Button
          onClick={() => {
            setDetails(false);
            openQuickLog({ tab: "bath" });
          }}
        >
          <SlidersHorizontal aria-hidden className="size-4" />
          {t("bath.addDetails")}
        </Button>
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-bold">{t("bath.whyToggle")}</h3>
          <p className="text-sm leading-relaxed text-muted">{t("bath.whyBody")}</p>
        </div>
        <Button variant="ghost" className="self-start" onClick={hideRow}>
          <EyeOff aria-hidden className="size-4" />
          {t("care.hideRow", { name: t("bath.title") })}
        </Button>
      </Sheet>
    </>
  );
}
