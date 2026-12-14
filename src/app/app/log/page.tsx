"use client";

import { Bath as BathIcon, Droplet, Heart, Moon, Pencil, Pill, Search, Share2, Trash2, Utensils } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BottleIcon, DiaperIcon, bottleFillLevel } from "@/components/activity-icons";
import { useApp } from "@/components/app-context";
import { Button, Card, Field, PageTitle, inputClass, useToast } from "@/components/ui";
import { EmptyState, MoonIllustration } from "@/components/illustrations";
import { useHasOlderLogs } from "@/db/hooks";
import { restore, softDelete } from "@/db/repo";
import type { Bath, Diaper, Feeding, Medication, Sleep } from "@/db/types";
import { isMilkFeeding } from "@/db/types";
import { bathDetails, bathExtras } from "@/features/bath/logic";
import { rescheduleFeedingReminder } from "@/features/reminders/actions";
import { StatTiles } from "@/features/feeding/stat-tiles";
import { summarizeSleepToday } from "@/features/feeding/stats";
import { TrendsCard } from "@/features/feeding/trends-card";
import { useRecent } from "@/features/feeding/use-recent";
import { daysToReach, localDateStart, matchesFilter, matchesQuery, type LogFilter } from "@/features/log/filter";
import { formatDose, translateMedUnit } from "@/features/medications/logic";
import { MedicationSheet } from "@/features/medications/medication-sheet";
import { buildDaySummary } from "@/features/summary/day-summary";
import { formatDurationShort } from "@/features/timers/timer-store";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { dayKey, deviceTz, formatClock, formatDayHeading, toDateInput } from "@/lib/time";
import { formatVolume } from "@/lib/units";

type Entry =
  | { kind: "feed"; at: number; tz: string; row: Feeding }
  | { kind: "diaper"; at: number; tz: string; row: Diaper }
  | { kind: "sleep"; at: number; tz: string; row: Sleep }
  | { kind: "med"; at: number; tz: string; row: Medication }
  | { kind: "bath"; at: number; tz: string; row: Bath };

/** Days (with entries) shown before older ones are collapsed. */
const RECENT_DAYS = 3;

export default function LogPage() {
  const { baby, settings, openQuickLog } = useApp();
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const [days, setDays] = useState(14);
  const [showOlder, setShowOlder] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [filter, setFilter] = useState<LogFilter>("all");
  const [query, setQuery] = useState("");
  const [jump, setJump] = useState("");
  const scrolledTo = useRef("");
  const [editingMed, setEditingMed] = useState<Medication | undefined>();
  const { feedings, diapers, sleeps, medications, baths, summary, now, since } = useRecent(days);
  const hasOlder = useHasOlderLogs(baby.id, since);

  const groups = useMemo(() => {
    if (!feedings || !diapers || !sleeps || !medications || !baths) return undefined;
    const entries: Entry[] = [
      ...feedings.map((row) => ({ kind: "feed" as const, at: row.at, tz: row.tz, row })),
      ...diapers.map((row) => ({ kind: "diaper" as const, at: row.at, tz: row.tz, row })),
      ...sleeps.map((row) => ({ kind: "sleep" as const, at: row.startedAt, tz: row.tz, row })),
      ...medications.map((row) => ({ kind: "med" as const, at: row.at, tz: row.tz, row })),
      ...baths.map((row) => ({ kind: "bath" as const, at: row.at, tz: row.tz, row })),
    ].sort((a, b) => b.at - a.at);
    const map = new Map<string, Entry[]>();
    for (const e of entries) {
      const key = dayKey(e.at, e.tz, settings.dayStartHour);
      map.set(key, [...(map.get(key) ?? []), e]);
    }
    return [...map.entries()];
  }, [feedings, diapers, sleeps, medications, baths, settings.dayStartHour]);

  async function remove(e: Entry) {
    const table = ({ feed: "feedings", diaper: "diapers", sleep: "sleeps", med: "medications", bath: "baths" } as const)[e.kind];
    await softDelete(table, [e.row.id]);
    if (e.kind === "feed" && isMilkFeeding(e.row)) await rescheduleFeedingReminder(baby.id);
    toast.show({
      message: t("common.deleted"),
      actionLabel: t("common.undo"),
      onAction: async () => {
        await restore(table, [e.row.id]);
        if (e.kind === "feed" && isMilkFeeding(e.row)) await rescheduleFeedingReminder(baby.id);
      },
    });
  }

  /** Everything searchable about an entry, in the words the user sees on screen. */
  function entryText(e: Entry): string {
    const parts: string[] = [];
    if (e.kind === "feed") parts.push(feedingTitle(e.row), e.row.food ?? "", e.row.milk ? t(`quick.${e.row.milk}` as MessageKey) : "");
    if (e.kind === "diaper") parts.push(t(`diaper.${e.row.type}` as MessageKey), detailText(e));
    if (e.kind === "sleep") parts.push(t("timer.sleepLabel"));
    if (e.kind === "med") parts.push(e.row.name);
    if (e.kind === "bath") parts.push(t("tracker.bath"), bathDetails(e.row, t), bathExtras(e.row, t));
    parts.push(e.row.note ?? "");
    return parts.join(" ");
  }

  /** Second line of a row: milk type, food flags, stool details and the note. */
  function detailText(e: Entry): string {
    const parts: string[] = [];
    if (e.kind === "feed" && e.row.kind === "bottle" && e.row.milk) parts.push(t(`quick.${e.row.milk}` as MessageKey));
    if (e.kind === "feed" && e.row.kind === "solid") {
      if (e.row.firstTime) parts.push(t("food.firstTime"));
      if (e.row.reaction && e.row.reaction !== "none") parts.push(`${t("food.reaction")}: ${t(`food.reaction.${e.row.reaction}` as MessageKey)}`);
    }
    if (e.kind === "diaper") {
      if (e.row.color) parts.push(t(`diaper.color.${e.row.color}` as MessageKey));
      if (e.row.consistency) parts.push(t(`diaper.consistency.${e.row.consistency}` as MessageKey));
      if (e.row.rash) parts.push(t("diaper.rash"));
    }
    if (e.kind === "bath") {
      const extras = bathExtras(e.row, t);
      if (extras) parts.push(extras);
    }
    if (e.row.note) parts.push(e.row.note);
    return parts.join(" · ");
  }

  function feedingTitle(f: Feeding) {
    if (f.kind === "solid") return `${t("quick.solids")}${f.food ? ` · ${f.food}` : ""}`;
    if (f.kind === "breast") {
      const side = f.side ? ` (${t(`timer.sideShort.${f.side}` as MessageKey)})` : "";
      const dur = f.durationSec ? ` · ${formatDurationShort(f.durationSec)}` : "";
      return `${t("timer.breastLabel")}${side}${dur}`;
    }
    if (f.kind === "pump") {
      const side = f.side ? ` (${t(`timer.sideShort.${f.side}` as MessageKey)})` : "";
      const parts = [
        f.amountMl !== undefined ? formatVolume(f.amountMl, f.enteredUnit ?? settings.volumeUnit) : "",
        f.durationSec ? formatDurationShort(f.durationSec) : "",
      ].filter(Boolean);
      return `${t("timer.pumpLabel")}${side}${parts.length ? ` · ${parts.join(" · ")}` : ""}`;
    }
    return f.amountMl !== undefined ? formatVolume(f.amountMl, f.enteredUnit ?? settings.volumeUnit) : t("log.feeding");
  }

  const recent = summary?.slice(-8);
  const filtering = filter !== "all" || query.trim() !== "";
  const shownGroups = groups
    ?.map(([key, entries]) => ({ key, entries, shown: entries.filter((e) => matchesFilter(e.kind, filter) && matchesQuery(entryText(e), query)) }))
    .filter((g) => !filtering || g.shown.length > 0);
  const collapsed = !showOlder && !filtering && !jump;
  const olderCount = filtering || jump ? 0 : Math.max(0, (shownGroups?.length ?? 0) - RECENT_DAYS);
  const visibleGroups = collapsed ? shownGroups?.slice(0, RECENT_DAYS) : shownGroups;
  const jumpStart = jump ? localDateStart(jump) : undefined;
  const jumpMissing = Boolean(groups && jumpStart !== undefined && jumpStart >= since && !groups.some(([k]) => k === jump));

  function goToDate(value: string) {
    setJump(value);
    scrolledTo.current = "";
    if (value) setDays((d) => daysToReach(value, now, d));
  }

  useEffect(() => {
    if (!jump || scrolledTo.current === jump) return;
    const el = document.getElementById(`day-${jump}`);
    if (el) {
      el.scrollIntoView({ block: "start" });
      scrolledTo.current = jump;
    }
  }, [jump, shownGroups]);

  async function shareSummary() {
    if (!summary) return;
    const todayKey = dayKey(now, deviceTz(), settings.dayStartHour);
    const today = <T extends { at: number; tz: string }>(rows: T[] | undefined) => (rows ?? []).filter((r) => dayKey(r.at, r.tz, settings.dayStartHour) === todayKey);
    const text = buildDaySummary({
      babyName: baby.name,
      dayLabel: formatDayHeading(todayKey, locale, now),
      feedings: today(feedings),
      diapers: today(diapers),
      medications: today(medications),
      baths: today(baths),
      sleep: summarizeSleepToday(sleeps ?? [], summary[summary.length - 1].start, now),
      unit: settings.volumeUnit,
      locale,
      t,
    });
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: baby.name, text });
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.show({ message: t("summary.copied") });
    } catch {
      toast.show({ message: t("common.copyFailed") });
    }
  }

  return (
    <div>
      <PageTitle
        action={
          <Button onClick={shareSummary} disabled={!summary}>
            <Share2 aria-hidden className="size-5" />
            <span className="hidden sm:inline">{t("summary.share")}</span>
            <span className="sr-only sm:hidden">{t("summary.share")}</span>
          </Button>
        }
      >
        {t("nav.log")}
      </PageTitle>
      {recent && feedings && sleeps && (
        <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <StatTiles days={recent} feedings={feedings.filter((f) => f.at >= now - 7 * 86_400_000)} sleeps={sleeps} now={now} />
          <TrendsCard />
        </div>
      )}

      <Card className="mb-4 flex flex-col gap-3">
        <button
          type="button"
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen((v) => !v)}
          className="-m-1 flex min-h-12 items-center justify-between gap-3 rounded-2xl p-1 text-left"
        >
          <span className="flex items-center gap-2 font-semibold">
            <Search aria-hidden className="size-5 text-muted" />
            {t("log.find")}
          </span>
          {(filtering || jump) && <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-extrabold text-primary-fg">{t("log.filterOn")}</span>}
        </button>
        {panelOpen && (
          <div className="animate-expand">
            <div className="flex flex-col gap-3">
              <Field label={t("log.search")}>
                {(id) => (
                  <input id={id} type="search" className={inputClass} value={query} maxLength={80} placeholder={t("log.searchPlaceholder")} onChange={(e) => setQuery(e.target.value)} />
                )}
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label={t("log.show")}>
                  {(id) => (
                    <select id={id} className={inputClass} value={filter} onChange={(e) => setFilter(e.target.value as LogFilter)}>
                      <option value="all">{t("log.filter.all")}</option>
                      <option value="feed">{t("log.filter.feed")}</option>
                      <option value="diaper">{t("log.filter.diaper")}</option>
                      <option value="sleep">{t("log.filter.sleep")}</option>
                      <option value="med">{t("log.filter.med")}</option>
                      <option value="bath">{t("log.filter.bath")}</option>
                    </select>
                  )}
                </Field>
                <Field label={t("log.jump")}>
                  {(id) => <input id={id} type="date" className={inputClass} value={jump} max={toDateInput(now)} onChange={(e) => goToDate(e.target.value)} />}
                </Field>
              </div>
              {(filtering || jump) && (
                <Button
                  onClick={() => {
                    setFilter("all");
                    setQuery("");
                    setJump("");
                  }}
                >
                  {t("log.clear")}
                </Button>
              )}
            </div>
          </div>
        )}
        {jumpMissing && <p className="text-sm font-semibold">{t("log.noEntriesOn")}</p>}
      </Card>

      {groups && groups.length === 0 && (
        <Card>
          <EmptyState art={<MoonIllustration />} text={t("log.empty")}>
            <Button variant="primary" className="mt-2" onClick={() => openQuickLog({ tab: "feed" })}>
              {t("quick.logFeeding")}
            </Button>
          </EmptyState>
        </Card>
      )}

      {filtering && shownGroups && shownGroups.length === 0 && (
        <Card>
          <p className="text-center text-muted">{t("log.noMatches")}</p>
        </Card>
      )}

      <div className="flex flex-col gap-5">
        {visibleGroups?.map(({ key, entries, shown }) => {
          const ml = entries.reduce((a, e) => a + (e.kind === "feed" && isMilkFeeding(e.row) ? (e.row.amountMl ?? 0) : 0), 0);
          const count = entries.filter((e) => e.kind === "feed" && isMilkFeeding(e.row)).length;
          return (
            <section key={key} aria-labelledby={`day-${key}`}>
              <div className="mb-2 flex items-baseline justify-between">
                <h2 id={`day-${key}`} className="scroll-mt-4 text-sm font-semibold uppercase tracking-wide text-muted">
                  {formatDayHeading(key, locale, now)}
                </h2>
                <p className="text-sm text-muted">
                  {count === 1 ? t("log.oneFeeding") : t("log.manyFeedings", { n: count })}
                  {ml > 0 ? ` · ${formatVolume(ml, settings.volumeUnit)}` : ""}
                </p>
              </div>
              <ul className="overflow-hidden rounded-[1.75rem] border border-line bg-surface shadow-soft">
                {shown.map((e) => {
                  const iconStyle =
                    e.kind === "sleep"
                      ? "bg-sleep-tint text-sleep-ink"
                      : e.kind === "diaper"
                        ? "bg-diaper-tint text-diaper-ink"
                        : e.kind === "bath"
                          ? "bg-bath-tint text-bath-ink"
                          : e.kind === "med" || e.row.kind === "pump"
                            ? "bg-remind-tint text-remind-ink"
                            : "bg-feed-tint text-feed-ink";
                  return (
                    <li key={e.row.id} className="flex items-center gap-3 border-b border-line p-3 last:border-b-0">
                      <span className={`grid size-11 shrink-0 place-items-center rounded-full ${iconStyle}`}>
                        {e.kind === "sleep" && <Moon aria-hidden className="size-5" />}
                        {e.kind === "diaper" && <DiaperIcon type={e.row.type} className="size-5" />}
                        {e.kind === "med" && <Pill aria-hidden className="size-5" />}
                        {e.kind === "bath" && <BathIcon aria-hidden className="size-5" />}
                        {e.kind === "feed" && e.row.kind === "breast" && <Heart aria-hidden className="size-5" />}
                        {e.kind === "feed" && e.row.kind === "pump" && <Droplet aria-hidden className="size-5" />}
                        {e.kind === "feed" && e.row.kind === "solid" && <Utensils aria-hidden className="size-5" />}
                        {e.kind === "feed" && e.row.kind !== "breast" && e.row.kind !== "pump" && e.row.kind !== "solid" && (
                          <BottleIcon level={bottleFillLevel(e.row.amountMl)} className="size-5" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold [overflow-wrap:anywhere]">
                          {e.kind === "feed"
                            ? feedingTitle(e.row)
                            : e.kind === "diaper"
                              ? t(`diaper.${e.row.type}` as MessageKey)
                              : e.kind === "med"
                                ? `${e.row.name} · ${formatDose(e.row.dose, translateMedUnit(e.row.unit, t))}`
                                : e.kind === "bath"
                                  ? `${t("tracker.bath")} · ${bathDetails(e.row, t)}`
                                  : e.row.endedAt
                                  ? `${t("timer.sleepLabel")} · ${formatDurationShort((e.row.endedAt - e.row.startedAt) / 1000)}`
                                  : t("timer.activeSleep")}
                          <span className="ml-2 font-normal text-muted">
                            {e.kind === "sleep" && e.row.endedAt
                              ? `${formatClock(e.row.startedAt, locale)} – ${formatClock(e.row.endedAt, locale)}`
                              : formatClock(e.at, locale)}
                          </span>
                        </p>
                        {detailText(e) && <p className="truncate text-sm text-muted">{detailText(e)}</p>}
                      </div>
                      <button
                        type="button"
                        aria-label={t("common.edit")}
                        className="grid size-12 place-items-center rounded-full hover:bg-surface2"
                        onClick={() =>
                          e.kind === "feed"
                            ? openQuickLog({ editFeedingId: e.row.id })
                            : e.kind === "sleep"
                              ? openQuickLog({ editSleepId: e.row.id })
                              : e.kind === "diaper"
                                ? openQuickLog({ editDiaperId: e.row.id })
                                : e.kind === "bath"
                                  ? openQuickLog({ editBathId: e.row.id })
                                  : setEditingMed(e.row)
                        }
                      >
                        <Pencil aria-hidden className="size-5" />
                      </button>
                      <button
                        type="button"
                        aria-label={t("common.delete")}
                        className="grid size-12 place-items-center rounded-full hover:bg-surface2"
                        onClick={() => remove(e)}
                      >
                        <Trash2 aria-hidden className="size-5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {olderCount > 0 && (
        <Button className="mt-5 w-full" aria-expanded={showOlder} onClick={() => setShowOlder((v) => !v)}>
          {showOlder ? t("log.hideOlder") : t("log.showOlder", { n: olderCount })}
        </Button>
      )}
      {hasOlder && (showOlder || olderCount === 0) && (
        <Button className="mt-5 w-full" onClick={() => setDays((d) => d + 14)}>
          {t("log.loadMore")}
        </Button>
      )}
      <MedicationSheet open={Boolean(editingMed)} editing={editingMed} onClose={() => setEditingMed(undefined)} />
    </div>
  );
}
