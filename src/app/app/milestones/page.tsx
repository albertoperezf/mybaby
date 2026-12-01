"use client";

import clsx from "clsx";
import { Check, Download, ExternalLink, Pencil, Printer, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { useApp, useNow } from "@/components/app-context";
import { HealthTabs } from "@/components/health-tabs";
import { Button, Card, PageTitle, SectionTitle, radioKeyDown, useToast } from "@/components/ui";
import { useMilestones } from "@/db/hooks";
import { backupFilename, buildCsv } from "@/features/backup/export";
import { saveFile } from "@/features/backup/save-file";
import {
  MILESTONES_SOURCE,
  MILESTONE_CATEGORIES,
  MILESTONE_STAGES,
  type MilestoneStage,
  type MilestoneTemplate,
} from "@/features/milestones/data";
import { groupByCategory, indexMilestones, milestonesForStage, recommendedStage, stageProgress } from "@/features/milestones/logic";
import { MilestoneSheet } from "@/features/milestones/milestone-sheet";
import { toggleMilestone } from "@/features/milestones/repo";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { trackFeature } from "@/lib/telemetry";
import { formatDate, toDateInput } from "@/lib/time";
import { DAYS_PER_MONTH, ageInDays, isPreterm } from "@/lib/who";

export default function MilestonesPage() {
  const { baby } = useApp();
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const now = useNow(60_000);
  const rows = useMilestones(baby.id);

  const todayIso = toDateInput(now);
  const preterm = isPreterm(baby.gestationalWeeks);
  const ageMonths = Math.max(0, ageInDays(baby.birthDate, todayIso, baby.gestationalWeeks, preterm) / DAYS_PER_MONTH);
  const defaultStage = recommendedStage(ageMonths);

  const [selectedStage, setSelectedStage] = useState<MilestoneStage | null>(null);
  const [editing, setEditing] = useState<MilestoneTemplate | null>(null);

  const stage = selectedStage ?? defaultStage;
  const byCode = useMemo(() => indexMilestones(rows ?? []), [rows]);
  const stageList = useMemo(() => milestonesForStage(stage), [stage]);
  const grouped = useMemo(() => groupByCategory(stageList), [stageList]);
  const progress = stageProgress(stage, byCode);
  const pct = progress.total ? Math.round((progress.achieved / progress.total) * 100) : 0;

  async function handleToggle(item: MilestoneTemplate) {
    const res = await toggleMilestone(baby.id, item.code, todayIso);
    if (res.achieved) {
      trackFeature("milestone_logged");
      toast.show({
        message: t("milestone.saved"),
        actionLabel: t("common.undo"),
        onAction: () => toggleMilestone(baby.id, item.code, todayIso),
      });
    }
  }

  async function exportCsv() {
    await saveFile(backupFilename("csv", "mybabylog-milestones"), await buildCsv("milestones"), "text/csv");
  }

  const sourceUrl = locale === "es" ? MILESTONES_SOURCE.urlEs : MILESTONES_SOURCE.url;

  return (
    <div>
      <HealthTabs />
      <PageTitle>{t("milestone.title")}</PageTitle>

      {/* Age stage selector pills */}
      <div
        role="radiogroup"
        aria-label={t("milestone.title")}
        onKeyDown={(e) => radioKeyDown(e, [...MILESTONE_STAGES], stage, setSelectedStage)}
        className="mb-4 flex gap-2 overflow-x-auto pb-1 print:hidden"
      >
        {MILESTONE_STAGES.map((m) => {
          const active = m === stage;
          const p = stageProgress(m, byCode);
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              onClick={() => setSelectedStage(m)}
              className={clsx(
                "flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-bold transition",
                active
                  ? "border-primary bg-primary text-primary-fg shadow-soft"
                  : "border-line bg-surface text-fg hover:bg-surface2",
              )}
            >
              <span>{t("milestone.stage", { n: m })}</span>
              <span className={clsx("text-xs tabular-nums", active ? "text-primary-fg" : "text-muted")}>
                {p.achieved}/{p.total}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          {/* Progress summary card */}
          <Card className="flex flex-col gap-3 !border-growth/35 !bg-growth-tint/50">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-growth-tint text-growth-ink">
                  <Sparkles aria-hidden className="size-5 text-growth" />
                </span>
                <div>
                  <h2 className="text-lg font-extrabold">{t("milestone.stageTitle", { n: stage })}</h2>
                  <p className="text-sm font-semibold text-muted">
                    {t("milestone.progress", { done: progress.achieved, total: progress.total })}
                  </p>
                </div>
              </div>
              <span className="text-xl font-extrabold tabular-nums text-growth-ink">{pct}%</span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={progress.achieved}
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-label={t("milestone.stageTitle", { n: stage })}
              className="h-2.5 w-full overflow-hidden rounded-full bg-surface"
            >
              <div
                className="h-full rounded-full bg-growth transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            {preterm && <p className="text-xs text-muted">{t("milestone.preterm")}</p>}
          </Card>

          {/* 4 CDC developmental domains */}
          {MILESTONE_CATEGORIES.map((cat) => {
            const items = grouped.get(cat) ?? [];
            if (items.length === 0) return null;
            return (
              <section key={cat} aria-labelledby={`cat-${cat}`}>
                <SectionTitle>{t(`milestone.cat.${cat}` as MessageKey)}</SectionTitle>
                <ul className="overflow-hidden rounded-[1.75rem] border border-line bg-surface shadow-soft">
                  {items.map((item) => {
                    const rec = byCode.get(item.code);
                    const done = Boolean(rec?.achievedOn);
                    return (
                      <li key={item.code} className="flex items-center gap-3 border-b border-line p-3 last:border-b-0">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={done}
                          aria-label={item[locale]}
                          onClick={() => void handleToggle(item)}
                          className={clsx(
                            "grid size-11 shrink-0 place-items-center rounded-full border-2 transition active:scale-95",
                            done
                              ? "border-ok bg-growth-tint text-ok"
                              : "border-line bg-surface2 text-transparent hover:border-primary",
                          )}
                        >
                          <Check aria-hidden className="size-5" strokeWidth={3} />
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className={clsx("text-sm font-semibold leading-snug", done && "text-fg")}>
                            {item[locale]}
                          </p>
                          {(rec?.achievedOn || rec?.note) && (
                            <p className="mt-0.5 truncate text-xs text-muted">
                              {rec.achievedOn ? t("milestone.achievedOn", { date: formatDate(rec.achievedOn, locale) }) : ""}
                              {rec.achievedOn && rec.note ? " · " : ""}
                              {rec.note ?? ""}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label={`${t("common.edit")}: ${item[locale]}`}
                          onClick={() => setEditing(item)}
                          className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface2 print:hidden"
                        >
                          <Pencil aria-hidden className="size-4 text-muted" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>

        {/* Sidebar: print, CSV, source & disclaimer */}
        <div className="flex flex-col gap-4 print:hidden">
          <Card className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Button className="flex-1 whitespace-nowrap" onClick={() => window.print()}>
                <Printer aria-hidden className="size-4" />
                {t("milestone.print")}
              </Button>
              <Button className="flex-1 whitespace-nowrap" onClick={exportCsv}>
                <Download aria-hidden className="size-4" />
                {t("backup.csvMilestones")}
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted">{t("milestone.disclaimer")}</p>
            <a
              href={sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 text-xs font-bold text-primary underline"
            >
              {t("milestone.source")}: {MILESTONES_SOURCE[locale]}
              <ExternalLink aria-hidden className="size-3.5" />
            </a>
          </Card>
        </div>
      </div>

      <MilestoneSheet
        open={editing !== null}
        template={editing}
        record={editing ? byCode.get(editing.code) : undefined}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}
