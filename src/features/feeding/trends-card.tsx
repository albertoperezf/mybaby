"use client";

import { useState } from "react";
import { Card, Segmented, SectionTitle } from "@/components/ui";
import { useApp } from "@/components/app-context";
import { useLocale, useT } from "@/i18n";
import { dayKey, deviceTz } from "@/lib/time";
import { formatVolume, toMl, volumeNumber } from "@/lib/units";
import { sleepSecondsByDay } from "./stats";
import { useRecent } from "./use-recent";

type Metric = "milk" | "diapers" | "sleep" | "baths";
type Range = 7 | 14 | 30;

const COLOR: Record<Metric, string> = { milk: "var(--feed)", diapers: "var(--diaper)", sleep: "var(--sleep)", baths: "var(--bath)" };

const W = 320;
const H = 140;
const PAD = { l: 4, r: 4, t: 16, b: 22 };

/** Pure SVG bars, one per day. Which days get an x label depends on the range so labels never collide. */
function Bars({ values, starts, color, label, range, locale }: { values: number[]; starts: number[]; color: string; label: string; range: Range; locale: string }) {
  const max = Math.max(1, ...values);
  const slot = (W - PAD.l - PAD.r) / values.length;
  const barW = Math.min(28, slot * 0.62);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "narrow" });
  const dayOfMonth = new Intl.DateTimeFormat(locale, { day: "numeric" });
  const labelAt = (i: number) => (range === 7 ? weekday.format(starts[i]) : (values.length - 1 - i) % (range === 14 ? 2 : 5) === 0 ? dayOfMonth.format(starts[i]) : "");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full">
      <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} stroke="var(--border)" />
      {values.map((v, i) => {
        const h = ((H - PAD.t - PAD.b) * v) / max;
        const x = PAD.l + slot * i + (slot - barW) / 2;
        const isToday = i === values.length - 1;
        return (
          <g key={starts[i]}>
            <rect x={x} y={H - PAD.b - h} width={barW} height={Math.max(h, v > 0 ? 2 : 0)} rx={Math.min(4, barW / 2)} fill={color} opacity={isToday ? 1 : 0.55} />
            {range === 7 && v > 0 && (
              <text x={x + barW / 2} y={H - PAD.b - h - 4} textAnchor="middle" fontSize="9" fill="var(--muted)">
                {Number.isInteger(v) ? v : v.toFixed(1)}
              </text>
            )}
            <text x={x + barW / 2} y={H - 7} textAnchor="middle" fontSize="10" fill="var(--muted)">
              {labelAt(i)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Daily milk, diapers, sleep or baths over the last 7, 14 or 30 days. */
export function TrendsCard() {
  const { settings } = useApp();
  const t = useT();
  const locale = useLocale();
  const [metric, setMetric] = useState<Metric>("milk");
  const [range, setRange] = useState<Range>(7);
  const { summary, sleeps, baths, now } = useRecent(range);
  if (!summary || !sleeps || !baths) return <Card className="h-56" aria-label={t("common.loading")} />;

  const unit = settings.volumeUnit;
  const sleepSec = sleepSecondsByDay(sleeps, summary, { tz: deviceTz(), now });
  const bathsPerDay = summary.map((d) => baths.filter((b) => dayKey(b.at, b.tz, settings.dayStartHour) === d.key).length);
  const values =
    metric === "milk"
      ? summary.map((d) => volumeNumber(d.ml, unit))
      : metric === "diapers"
        ? summary.map((d) => d.diapers)
        : metric === "baths"
          ? bathsPerDay
          : sleepSec.map((s) => Math.round((s / 3600) * 10) / 10);
  const withData = values.filter((v) => v > 0);
  const avg = withData.length ? withData.reduce((a, v) => a + v, 0) / withData.length : null;
  const bathTotal = bathsPerDay.reduce((a, n) => a + n, 0);
  const avgText =
    avg === null
      ? "-"
      : metric === "milk"
        ? formatVolume(toMl(avg, unit), unit)
        : metric === "sleep"
          ? t("trends.hours", { n: avg.toFixed(1) })
          : avg.toFixed(1);
  const metricLabel = t(`trends.${metric}`);

  return (
    <Card className="flex flex-col gap-3">
      <SectionTitle>{t("trends.title")}</SectionTitle>
      <Segmented
        label={t("trends.metric")}
        value={metric}
        onChange={setMetric}
        options={[
          { value: "milk" as Metric, label: t("trends.milk") },
          { value: "diapers" as Metric, label: t("trends.diapers") },
          { value: "sleep" as Metric, label: t("trends.sleep") },
          { value: "baths" as Metric, label: t("trends.baths") },
        ]}
      />
      <Bars
        values={values}
        starts={summary.map((d) => d.start)}
        color={COLOR[metric]}
        label={t("trends.chartLabel", { metric: metricLabel, n: range })}
        range={range}
        locale={locale}
      />
      <p className="text-sm font-semibold">
        {metric === "baths"
          ? t("trends.bathTotal", { n: bathTotal, days: range, perWeek: (Math.round((bathTotal / range) * 7 * 10) / 10).toString() })
          : t("trends.average", { value: avgText })}
      </p>
      <Segmented
        label={t("trends.range")}
        value={range}
        onChange={setRange}
        options={([7, 14, 30] as Range[]).map((n) => ({ value: n, label: t("trends.days", { n }) }))}
      />
      <table className="sr-only">
        <caption>{t("trends.chartLabel", { metric: metricLabel, n: range })}</caption>
        <tbody>
          {summary.map((d, i) => (
            <tr key={d.key}>
              <th scope="row">{d.key}</th>
              <td>{values[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
