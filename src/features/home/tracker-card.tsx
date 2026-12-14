"use client";

import clsx from "clsx";
import type { ReactNode } from "react";
import type { HomeTracker } from "@/db/types";
import type { FeedState } from "@/features/feeding/progress";

export type RingState = FeedState | "asleep";
export type TrackerSize = 1 | 2 | 3;

const R = 72;
const C = 2 * Math.PI * R;

const STATE_STROKE: Record<RingState, string> = {
  fresh: "var(--feed)",
  soon: "var(--warn)",
  due: "var(--danger)",
  overdue: "var(--danger)",
  asleep: "var(--sleep)",
};

const TONE_INK: Record<HomeTracker, string> = { feed: "text-feed-ink", diaper: "text-diaper-ink", nap: "text-sleep-ink", bath: "text-bath-ink" };
const TONE_PILL: Record<HomeTracker, string> = {
  feed: "bg-feed-tint text-feed-ink",
  diaper: "bg-diaper-tint text-diaper-ink",
  nap: "bg-sleep-tint text-sleep-ink",
  bath: "bg-bath-tint text-bath-ink",
};

const RING_BOX: Record<TrackerSize, string> = {
  1: "size-36 sm:size-44",
  2: "size-32 sm:size-40",
  3: "aspect-square w-full max-w-28",
};
const ICON_BOX: Record<TrackerSize, string> = {
  1: "[&_svg]:!size-16 sm:[&_svg]:!size-20",
  2: "[&_svg]:!size-14",
  3: "[&_svg]:!size-9",
};

/** Everything a tracker needs to draw itself; the logic that fills it lives next to each tracker. */
export interface TrackerView {
  id: HomeTracker;
  name: string;
  ariaLabel: string;
  ratio: number | null;
  state: RingState;
  /** Big number in the ring; null shows the empty state. */
  value: string | null;
  valueKey?: string;
  sub: string;
  detailLabel: string;
  detail: string;
  stateText: string;
  extra?: string;
  emptyTitle: string;
  emptyHint: string;
  icon: ReactNode;
  /** Same layout as a loaded tracker, with the content hidden, so nothing moves when data arrives. */
  loading?: boolean;
}

export const loadingView = (id: HomeTracker, name: string): TrackerView => ({
  id,
  name,
  ariaLabel: "",
  ratio: null,
  state: "fresh",
  value: "\u00a0",
  sub: "\u00a0",
  detailLabel: "\u00a0",
  detail: "\u00a0",
  stateText: "\u00a0",
  extra: "\u00a0",
  emptyTitle: "",
  emptyHint: "",
  icon: null,
  loading: true,
});

function valueSize(size: TrackerSize, len: number): string {
  if (size === 1) return len >= 8 ? "text-base sm:text-xl" : len >= 6 ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl";
  if (size === 2) return len >= 8 ? "text-lg" : len >= 6 ? "text-xl" : "text-2xl";
  return len >= 8 ? "text-xs" : len >= 6 ? "text-sm" : "text-xl";
}

function RingSvg({ ratio, state }: { ratio: number | null; state: RingState }) {
  const progress = ratio === null ? 0 : Math.min(ratio, 1);
  return (
    <svg viewBox="0 0 176 176" aria-hidden className="absolute inset-0 size-full -rotate-90">
      <circle cx="88" cy="88" r={R} fill="none" stroke="var(--surface)" strokeOpacity={0.75} strokeWidth="14" strokeDasharray={ratio === null ? "2 12" : undefined} strokeLinecap="round" />
      {ratio !== null && (
        <circle
          cx="88"
          cy="88"
          r={R}
          fill="none"
          stroke={STATE_STROKE[state]}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - progress)}
          style={{ transition: "stroke-dashoffset 700ms cubic-bezier(0.2, 0.8, 0.2, 1)" }}
        />
      )}
    </svg>
  );
}

function Ring({ view, size }: { view: TrackerView; size: TrackerSize }) {
  const { ratio, state, value } = view;
  return (
    <div
      role={view.loading ? undefined : "img"}
      aria-label={view.loading ? undefined : view.ariaLabel}
      aria-hidden={view.loading || undefined}
      className={clsx("relative grid shrink-0 place-items-center", RING_BOX[size])}
    >
      <RingSvg ratio={ratio} state={state} />
      <div className={clsx("relative flex w-full flex-col items-center text-center", size === 3 ? "px-2" : "px-4 sm:px-5")}>
        {value === null ? (
          <span className={clsx(TONE_INK[view.id], ICON_BOX[size])}>{view.icon}</span>
        ) : (
          <>
            <span key={view.valueKey} className={clsx("animate-pop whitespace-nowrap font-extrabold leading-none tabular-nums", TONE_INK[view.id], valueSize(size, value.length))}>
              {value}
            </span>
            {size !== 3 && (
              <span className="mt-1 max-w-20 text-center text-[0.625rem] font-bold uppercase leading-tight tracking-wide text-muted sm:max-w-28 sm:text-xs">
                {view.sub}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function StatePill({ view, className }: { view: TrackerView; className?: string }) {
  const { state } = view;
  return (
    <p
      className={clsx(
        "inline-flex rounded-full px-3 py-1 font-extrabold",
        view.loading && "invisible",
        state === "fresh" || state === "asleep" ? TONE_PILL[view.id] : "bg-surface",
        state === "soon" && "text-warn",
        (state === "due" || state === "overdue") && "text-danger",
        className,
      )}
    >
      {view.stateText}
    </p>
  );
}

/** One timer in the Home hero. One tracker gets the large layout; two or three share the row. */
export function TrackerCard({ view, size, compact }: { view: TrackerView; size: TrackerSize; compact?: boolean }) {
  const hide = view.loading ? "invisible" : undefined;
  if (compact) return <CompactTracker view={view} showExtra={size < 3} />;
  if (size === 1) {
    return (
      <div className="flex items-center gap-4 sm:gap-6">
        <Ring view={view} size={size} />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
          {view.value === null ? (
            <>
              <p className="text-xl font-extrabold">{view.emptyTitle}</p>
              <p className="text-muted">{view.emptyHint}</p>
            </>
          ) : (
            <>
              <p className={clsx("text-sm font-bold uppercase tracking-wide text-muted", hide)}>{view.detailLabel}</p>
              <p className={clsx("text-xl font-extrabold", hide)}>{view.detail}</p>
              <StatePill view={view} className="text-sm" />
              {view.extra && <p className={clsx("text-muted", hide)}>{view.extra}</p>}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
      <Ring view={view} size={size} />
      <p className="text-xs font-bold uppercase tracking-wide text-muted">{view.name}</p>
      {view.value === null ? (
        <p className="text-xs font-semibold">{view.emptyTitle}</p>
      ) : (
        <>
          <StatePill view={view} className={size === 3 ? "px-2 py-0.5 text-xs" : "text-sm"} />
          <p className={clsx("font-semibold", size === 3 ? "text-xs" : "text-sm", hide)}>{view.detail}</p>
          {size === 2 && view.extra && <p className={clsx("text-xs text-muted", hide)}>{view.extra}</p>}
        </>
      )}
    </div>
  );
}

/** The same facts as the ring layout in one slim row; the ring shrinks to a progress badge. */
function CompactTracker({ view, showExtra }: { view: TrackerView; showExtra: boolean }) {
  const hide = view.loading ? "invisible" : undefined;
  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-2xl bg-surface/70 px-2.5 py-1.5" aria-hidden={view.loading || undefined}>
      <span aria-hidden className="relative grid size-10 shrink-0 place-items-center">
        <RingSvg ratio={view.ratio} state={view.state} />
        <span className={clsx("relative [&_svg]:!size-5", TONE_INK[view.id])}>{view.icon}</span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="flex min-w-0 items-baseline gap-1.5">
            {view.value === null ? (
              <span className="text-xs font-bold uppercase tracking-wide text-muted">{view.name}</span>
            ) : (
              <>
                <span key={view.valueKey} className={clsx("animate-pop whitespace-nowrap text-base font-extrabold leading-5 tabular-nums", TONE_INK[view.id], hide)}>
                  {view.value}
                </span>
                <span className="sr-only">{view.sub}</span>
                <span className="truncate text-xs font-bold uppercase tracking-wide text-muted">{view.name}</span>
              </>
            )}
          </p>
          {view.value !== null && <StatePill view={view} className="shrink-0 whitespace-nowrap !px-2 !py-0 text-xs leading-5" />}
        </div>
        {view.value === null ? (
          <p className="text-sm font-semibold leading-5">{view.emptyTitle}</p>
        ) : (
          <p className={clsx("text-xs font-semibold leading-4 text-muted", hide)}>
            <span className="sr-only">{view.detailLabel}: </span>
            {view.detail}
            {showExtra && view.extra && ` · ${view.extra}`}
          </p>
        )}
      </div>
    </div>
  );
}
