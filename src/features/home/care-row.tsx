"use client";

import clsx from "clsx";
import { Check, Ellipsis } from "lucide-react";

/** Seven day dots (oldest first) with a summary on the right. The dots are decorative; the summary is the text. */
export function WeekStrip({
  days,
  locale,
  doneClass,
  children,
}: {
  days: { key: string; start: number; done: boolean }[];
  locale: string;
  doneClass: string;
  children: React.ReactNode;
}) {
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "narrow" });
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 rounded-2xl bg-surface2 px-3 py-2.5">
      <div className="flex items-center gap-1.5 sm:gap-2" aria-hidden>
        {days.map((d, idx) => (
          <span
            key={d.key}
            className={clsx(
              "grid size-7 place-items-center rounded-full text-xs font-extrabold",
              d.done ? doneClass : idx === days.length - 1 ? "border-2 border-dashed border-primary/60 bg-surface text-muted" : "bg-surface text-muted",
            )}
          >
            {d.done ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : weekday.format(new Date(d.start))}
          </span>
        ))}
      </div>
      <div className="ml-auto whitespace-nowrap text-right text-xs font-bold text-muted">{children}</div>
    </div>
  );
}

/** One line of the Daily care card: icon, what it is, its status, the one-tap action and a details button. */
export function CareRow({
  icon,
  iconClass,
  title,
  status,
  action,
  detailsLabel,
  onDetails,
}: {
  icon: React.ReactNode;
  iconClass: string;
  title: string;
  status: string;
  action: React.ReactNode;
  detailsLabel: string;
  onDetails: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 py-2">
      <span className={clsx("grid size-10 shrink-0 place-items-center rounded-full", iconClass)}>{icon}</span>
      <div className="min-w-[8.5rem] flex-1">
        <p className="text-sm font-extrabold leading-tight">{title}</p>
        <p className="text-xs text-muted">{status}</p>
      </div>
      <div className="ml-auto flex items-center gap-1">
        {action}
        <button
          type="button"
          aria-label={detailsLabel}
          onClick={onDetails}
          className="-mr-1 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-surface2 hover:text-fg"
        >
          <Ellipsis aria-hidden className="size-5" />
        </button>
      </div>
    </div>
  );
}
