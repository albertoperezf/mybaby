"use client";

import clsx from "clsx";
import { Bath, Moon, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { useApp, useNow } from "@/components/app-context";
import { DiaperIcon } from "@/components/activity-icons";
import { BabyAvatar } from "@/components/baby-avatar";
import { BottleIllustration } from "@/components/illustrations";
import { useActiveSleep, useLastBath, useLastDiaper, useLastFeeding, useLastSleepEnd, useReminders } from "@/db/hooks";
import { dayPart, feedRatio, feedState, type FeedState } from "@/features/feeding/progress";
import { formatDurationShort } from "@/features/timers/timer-store";
import { useLocale, useT } from "@/i18n";
import { formatAge } from "@/lib/age";
import { MIN, formatClock, formatElapsed, formatElapsedLong, toDateInput } from "@/lib/time";
import { formatVolume } from "@/lib/units";
import { ageInDays } from "@/lib/who";
import { TrackerCard, loadingView, type TrackerSize, type TrackerView } from "./tracker-card";
import { awakeWindowMin, normalizeTrackers } from "./trackers";
import { TrackersSheet } from "./trackers-editor";

type TrackerProps = { size: TrackerSize; compact: boolean };

/** Every tracker words the "due" tier in its own terms; the other tiers are shared. */
function useStateText(due: string) {
  const t = useT();
  return (state: FeedState) => (state === "due" ? due : t(`hero.state.${state}`));
}

function FeedTracker(props: TrackerProps) {
  const { baby, settings } = useApp();
  const t = useT();
  const locale = useLocale();
  const last = useLastFeeding(baby.id);
  const now = useNow(15_000, last?.id);
  const reminders = useReminders();
  const stateText = useStateText(t("hero.state.due"));
  if (last === undefined) return <TrackerCard view={loadingView("feed", t("tracker.feed"))} {...props} />;

  const reminder = reminders?.find((r) => r.babyId === baby.id && r.kind === "feeding-interval" && r.enabled);
  const next = reminder?.nextFireAt;
  const intervalMin = reminder?.schedule.type === "interval" ? reminder.schedule.everyMin : settings.defaultIntervalMin;
  const ratio = last ? feedRatio(now - last.at, intervalMin) : null;
  const state = ratio === null ? "fresh" : feedState(ratio);
  const elapsed = last ? formatElapsed(now - last.at) : "";

  const view: TrackerView = {
    id: "feed",
    name: t("tracker.feed"),
    ariaLabel: last ? t("home.agoLabel", { x: elapsed }) : t("home.noFeedings"),
    ratio,
    state,
    value: last ? elapsed : null,
    valueKey: last?.id,
    sub: t("hero.sinceLast"),
    detailLabel: t("home.lastFed"),
    detail: last
      ? `${
          last.kind === "breast"
            ? `${t("timer.breastLabel")}${last.durationSec ? ` ${formatDurationShort(last.durationSec)}` : ""} · `
            : last.amountMl !== undefined
              ? `${formatVolume(last.amountMl, settings.volumeUnit)} · `
              : ""
        }${formatClock(last.at, locale)}`
      : "",
    stateText: stateText(state),
    extra:
      next === undefined
        ? undefined
        : next <= now
          ? t("home.overdue", { x: formatElapsed(now - next) })
          : t("home.nextIn", { x: formatElapsed(next - now + MIN - 1), at: formatClock(next, locale) }),
    emptyTitle: t("home.noFeedings"),
    emptyHint: t("hero.emptyHint"),
    icon: <BottleIllustration />,
  };
  return <TrackerCard view={view} {...props} />;
}

function DiaperTracker(props: TrackerProps) {
  const { baby, settings } = useApp();
  const t = useT();
  const locale = useLocale();
  const last = useLastDiaper(baby.id);
  const now = useNow(15_000, last?.id);
  const stateText = useStateText(t("tracker.due.diaper"));
  if (last === undefined) return <TrackerCard view={loadingView("diaper", t("tracker.diaper"))} {...props} />;

  const ratio = last ? feedRatio(now - last.at, settings.diaperIntervalMin) : null;
  const state = ratio === null ? "fresh" : feedState(ratio);
  const elapsed = last ? formatElapsed(now - last.at) : "";
  const dueAt = last ? last.at + settings.diaperIntervalMin * MIN : 0;

  const view: TrackerView = {
    id: "diaper",
    name: t("tracker.diaper"),
    ariaLabel: last ? t("tracker.ariaDiaper", { x: elapsed }) : t("tracker.noDiapers"),
    ratio,
    state,
    value: last ? elapsed : null,
    valueKey: last?.id,
    sub: t("tracker.sinceDiaper"),
    detailLabel: t("tracker.lastDiaper"),
    detail: last ? `${t(`diaper.${last.type}`)} · ${formatClock(last.at, locale)}` : "",
    stateText: stateText(state),
    extra: !last
      ? undefined
      : dueAt <= now
        ? t("tracker.diaperOverdue", { x: formatElapsed(now - dueAt) })
        : t("tracker.nextDiaper", { x: formatElapsed(dueAt - now + MIN - 1), at: formatClock(dueAt, locale) }),
    emptyTitle: t("tracker.noDiapers"),
    emptyHint: t("tracker.noDiapersHint"),
    icon: <DiaperIcon type="wet" />,
  };
  return <TrackerCard view={view} {...props} />;
}

/** Awake time since the baby last woke up (the number that predicts the next nap), or the live sleep. */
function NapTracker(props: TrackerProps) {
  const { baby, settings } = useApp();
  const t = useT();
  const locale = useLocale();
  const active = useActiveSleep(baby.id);
  const lastEnd = useLastSleepEnd(baby.id);
  const now = useNow(15_000, `${active?.id}|${lastEnd?.id}|${lastEnd?.endedAt}`);
  const stateText = useStateText(t("tracker.due.nap"));
  if (active === undefined || lastEnd === undefined) return <TrackerCard view={loadingView("nap", t("tracker.nap"))} {...props} />;

  const base = { id: "nap" as const, name: t("tracker.nap"), emptyTitle: t("tracker.noNaps"), emptyHint: t("tracker.noNapsHint"), icon: <Moon aria-hidden /> };

  if (active) {
    const elapsed = formatElapsed(now - active.startedAt);
    const view: TrackerView = {
      ...base,
      ariaLabel: t("tracker.ariaAsleep", { x: elapsed }),
      ratio: 1,
      state: "asleep",
      value: elapsed,
      valueKey: active.id,
      sub: t("tracker.asleep"),
      detailLabel: t("timer.sleeping"),
      detail: t("timer.startedAt", { at: formatClock(active.startedAt, locale) }),
      stateText: t("timer.sleeping"),
    };
    return <TrackerCard view={view} {...props} />;
  }

  const windowMin = settings.napWindowMin > 0 ? settings.napWindowMin : awakeWindowMin(ageInDays(baby.birthDate, toDateInput(now)));
  const ratio = lastEnd ? feedRatio(now - lastEnd.endedAt, windowMin) : null;
  const state = ratio === null ? "fresh" : feedState(ratio);
  const elapsed = lastEnd ? formatElapsed(now - lastEnd.endedAt) : "";
  const dueAt = lastEnd ? lastEnd.endedAt + windowMin * MIN : 0;

  const view: TrackerView = {
    ...base,
    ariaLabel: lastEnd ? t("tracker.ariaAwake", { x: elapsed }) : t("tracker.noNaps"),
    ratio,
    state,
    value: lastEnd ? elapsed : null,
    valueKey: lastEnd ? `${lastEnd.id}-${lastEnd.endedAt}` : undefined,
    sub: t("tracker.awake"),
    detailLabel: t("tracker.lastNap"),
    detail: lastEnd ? `${formatDurationShort((lastEnd.endedAt - lastEnd.startedAt) / 1000)} · ${formatClock(lastEnd.endedAt, locale)}` : "",
    stateText: stateText(state),
    extra: !lastEnd
      ? undefined
      : dueAt <= now
        ? t("tracker.napOverdue", { x: formatElapsed(now - dueAt) })
        : t("tracker.nextNap", { x: formatElapsed(dueAt - now + MIN - 1) }),
  };
  return <TrackerCard view={view} {...props} />;
}

/** Days since the last bath, counted toward the chosen bath interval. */
function BathTracker(props: TrackerProps) {
  const { baby, settings } = useApp();
  const t = useT();
  const locale = useLocale();
  const last = useLastBath(baby.id);
  const now = useNow(60_000, last?.id);
  const stateText = useStateText(t("tracker.due.bath"));
  if (last === undefined) return <TrackerCard view={loadingView("bath", t("tracker.bath"))} {...props} />;

  const intervalMin = settings.bathIntervalDays * 24 * 60;
  const ratio = last ? feedRatio(now - last.at, intervalMin) : null;
  const state = ratio === null ? "fresh" : feedState(ratio);
  const elapsed = last ? formatElapsedLong(now - last.at) : "";
  const dueAt = last ? last.at + intervalMin * MIN : 0;
  const when = !last
    ? ""
    : toDateInput(last.at) === toDateInput(now)
      ? formatClock(last.at, locale)
      : new Intl.DateTimeFormat(locale, { weekday: "short", hour: "numeric", minute: "2-digit" }).format(last.at);

  const view: TrackerView = {
    id: "bath",
    name: t("tracker.bath"),
    ariaLabel: last ? t("tracker.ariaBath", { x: elapsed }) : t("tracker.noBaths"),
    ratio,
    state,
    value: last ? elapsed : null,
    valueKey: last?.id,
    sub: t("tracker.sinceBath"),
    detailLabel: t("tracker.lastBath"),
    detail: last ? `${t(`bath.type.${last.type}`)} · ${when}` : "",
    stateText: stateText(state),
    extra: !last
      ? undefined
      : dueAt <= now
        ? t("tracker.bathOverdue", { x: formatElapsedLong(now - dueAt) })
        : t("tracker.nextBath", { x: formatElapsedLong(dueAt - now + MIN - 1) }),
    emptyTitle: t("tracker.noBaths"),
    emptyHint: t("tracker.noBathsHint"),
    icon: <Bath aria-hidden />,
  };
  return <TrackerCard view={view} {...props} />;
}

const TRACKER_VIEWS = { feed: FeedTracker, diaper: DiaperTracker, nap: NapTracker, bath: BathTracker };
const COLUMNS: Record<TrackerSize, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3" };

/** At a glance: time since the last feed, diaper change and nap (1 to 3, chosen per device). */
export function Hero() {
  const { baby, settings } = useApp();
  const t = useT();
  const now = useNow(60_000);
  const [customizing, setCustomizing] = useState(false);
  const trackers = normalizeTrackers(settings.homeTrackers);
  const size = trackers.length as TrackerSize;
  const compact = settings.heroLayout === "compact";
  const age = formatAge(ageInDays(baby.birthDate, toDateInput(now)), t);

  return (
    <section
      aria-label={t("home.glance")}
      className={clsx("animate-rise overflow-hidden rounded-[2rem] border border-line shadow-soft", compact ? "p-3.5" : "p-5")}
      style={{ background: "linear-gradient(145deg, var(--hero-from), var(--hero-to))" }}
    >
      <div className={clsx("flex items-center", compact ? "gap-2.5" : "gap-3")}>
        <BabyAvatar baby={baby} size={compact ? "sm" : "md"} />
        <div className="min-w-0">
          <p className={clsx("font-semibold text-muted", compact ? "text-xs" : "text-sm")}>{t(`greet.${dayPart(new Date(now).getHours())}`)}</p>
          <h1 className={clsx("truncate font-extrabold leading-tight tracking-tight", compact ? "text-lg" : "text-2xl")}>{baby.name}</h1>
        </div>
        <span className="ml-auto shrink-0 rounded-full bg-surface/70 px-3 py-1 text-sm font-bold text-feed-ink">{age}</span>
        <button
          type="button"
          aria-label={t("tracker.customize")}
          onClick={() => setCustomizing(true)}
          className="-mr-1 grid size-11 shrink-0 place-items-center rounded-full bg-surface/70 text-fg"
        >
          <SlidersHorizontal aria-hidden className="size-5" />
        </button>
      </div>

      {compact ? (
        <ul className="mt-2.5 flex flex-col gap-1.5">
          {trackers.map((id) => {
            const Tracker = TRACKER_VIEWS[id];
            return (
              <li key={id}>
                <Tracker size={size} compact />
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={clsx("mt-4 grid items-start gap-2 sm:gap-4", COLUMNS[size])}>
          {trackers.map((id) => {
            const Tracker = TRACKER_VIEWS[id];
            return <Tracker key={id} size={size} compact={false} />;
          })}
        </div>
      )}

      <TrackersSheet open={customizing} onClose={() => setCustomizing(false)} />
    </section>
  );
}
