"use client";

import clsx from "clsx";
import { Check, Droplets, Heart, Milk, Moon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/db/types";
import { radioKeyDown } from "@/components/ui";
import { LANDING_COPY } from "./landing-content";

type PreviewTheme = "light" | "dark" | "night";

const R = 52;
const C = 2 * Math.PI * R;

interface MiniRingProps {
  ratio: number;
  value: string;
  sub: string;
  stroke: string;
  ink: string;
  pillClass: string;
  name: string;
  pill: string;
  pulseKey: number;
}

/** One of the three at-a-glance rings shown in the app's Home hero. */
function MiniRing({ ratio, value, sub, stroke, ink, pillClass, name, pill, pulseKey }: MiniRingProps) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 text-center">
      <div className="relative grid aspect-square w-full max-w-[78px] place-items-center">
        <svg viewBox="0 0 124 124" aria-hidden className="absolute inset-0 size-full -rotate-90">
          <circle cx="62" cy="62" r={R} fill="none" stroke="var(--surface)" strokeOpacity={0.75} strokeWidth="11" />
          <circle
            cx="62"
            cy="62"
            r={R}
            fill="none"
            stroke={stroke}
            strokeWidth="11"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - ratio)}
            style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.2, 0.8, 0.2, 1)" }}
          />
        </svg>
        <div className="relative flex flex-col items-center px-1.5">
          <span key={pulseKey} className={clsx("animate-pop text-sm font-extrabold leading-none tabular-nums", ink)}>
            {value}
          </span>
          <span className="mt-0.5 text-[8px] font-bold uppercase leading-tight text-muted">{sub}</span>
        </div>
      </div>
      <p className="text-[10px] font-bold uppercase tracking-wide text-muted">{name}</p>
      <span className={clsx("inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold", pillClass)}>{pill}</span>
    </div>
  );
}

export function PhonePreview({ locale }: { locale: Locale }) {
  const copy = LANDING_COPY[locale].preview;
  const [theme, setTheme] = useState<PreviewTheme>("light");
  const [fedNow, setFedNow] = useState(false);
  const [changedNow, setChangedNow] = useState(false);
  const [sleeping, setSleeping] = useState(false);
  const [woke, setWoke] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pulseKey, setPulseKey] = useState(0);
  const [diaperPulse, setDiaperPulse] = useState(0);
  const partnerTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(partnerTimer.current), []);

  /** Shows the local toast, then the "your partner's phone is up to date" one. */
  function announce(message: string) {
    clearTimeout(partnerTimer.current);
    setToast(message);
    partnerTimer.current = setTimeout(() => setToast(copy.partnerToast), 1400);
  }

  function triggerFeed(amount: string) {
    setFedNow(true);
    setPulseKey((k) => k + 1);
    announce(copy.loggedToast.replace("{amount}", amount));
  }

  function triggerDiaper() {
    setChangedNow(true);
    setDiaperPulse((k) => k + 1);
    announce(copy.diaperToast);
  }

  function toggleSleep() {
    clearTimeout(partnerTimer.current);
    const next = !sleeping;
    setSleeping(next);
    if (!next) setWoke(true);
    setToast(next ? copy.sleepToast : copy.wakeToast);
  }

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Theme switcher for the live preview */}
      <div
        role="radiogroup"
        aria-label={copy.themeLabel}
        onKeyDown={(e) => radioKeyDown(e, ["light", "dark", "night"] as PreviewTheme[], theme, setTheme)}
        className="inline-flex gap-1 rounded-full border border-line bg-surface p-1 shadow-soft"
      >
        {(
          [
            ["light", copy.light],
            ["dark", copy.dark],
            ["night", copy.night],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            role="radio"
            aria-checked={theme === val}
            tabIndex={theme === val ? 0 : -1}
            onClick={() => setTheme(val)}
            className={clsx(
              "min-h-9 rounded-full px-3.5 text-xs font-bold transition",
              theme === val ? "bg-primary text-primary-fg" : "text-muted hover:text-fg",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Phone shell */}
      <div
        data-theme={theme}
        className="relative w-full max-w-[320px] overflow-hidden rounded-[2.5rem] border-[6px] border-line bg-bg p-3.5 text-fg shadow-soft transition-colors duration-300"
      >
        {/* Dynamic island pill */}
        <div aria-hidden className="mx-auto mb-3 h-4 w-24 rounded-full bg-fg/15" />

        {/* Mini hero card */}
        <div
          className="rounded-[1.5rem] border border-line p-3.5 shadow-soft"
          style={{ background: "linear-gradient(145deg, var(--hero-from), var(--hero-to))" }}
        >
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-base shadow-soft"
            >
              🐻
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-muted">{copy.greeting}</p>
              <p className="truncate text-base font-extrabold leading-tight">Leo</p>
            </div>
            <span className="ml-auto rounded-full bg-surface/80 px-2.5 py-0.5 text-xs font-bold text-feed-ink">
              {copy.babyAge}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1.5">
            <MiniRing
              ratio={fedNow ? 0.06 : 0.62}
              value={fedNow ? "<1m" : "1h 45m"}
              sub={copy.sinceLast}
              stroke="var(--feed)"
              ink="text-feed-ink"
              pillClass="bg-feed-tint text-feed-ink"
              name={copy.feed}
              pill={fedNow ? copy.justFed : copy.onTrack}
              pulseKey={pulseKey}
            />
            <MiniRing
              ratio={changedNow ? 0.04 : 0.35}
              value={changedNow ? "<1m" : "55m"}
              sub={copy.sinceChange}
              stroke="var(--diaper)"
              ink="text-diaper-ink"
              pillClass="bg-diaper-tint text-diaper-ink"
              name={copy.diaper}
              pill={changedNow ? copy.changedNow : copy.onTrack}
              pulseKey={diaperPulse}
            />
            <MiniRing
              ratio={sleeping ? 1 : woke ? 0.04 : 0.7}
              value={sleeping ? "24m" : woke ? "<1m" : "1h 10m"}
              sub={sleeping ? copy.sleeping : copy.awakeSince}
              stroke={sleeping ? "var(--sleep)" : "var(--feed)"}
              ink="text-sleep-ink"
              pillClass="bg-sleep-tint text-sleep-ink"
              name={copy.nap}
              pill={sleeping ? copy.sleeping : copy.onTrack}
              pulseKey={Number(sleeping) * 2 + Number(woke)}
            />
          </div>
        </div>

        {/* Mini action row */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={toggleSleep}
            className={clsx(
              "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl border px-1 text-xs font-bold transition active:scale-[0.96]",
              sleeping
                ? "border-primary bg-primary text-primary-fg shadow-soft"
                : "border-sleep/30 bg-sleep-tint text-sleep-ink",
            )}
          >
            <Moon aria-hidden className={clsx("size-4", !sleeping && "text-sleep")} />
            <span>{sleeping ? copy.wakeUp : copy.sleep}</span>
          </button>
          <button
            type="button"
            onClick={triggerDiaper}
            className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl border border-diaper/30 bg-diaper-tint px-1 text-xs font-bold text-diaper-ink transition active:scale-[0.96]"
          >
            <Droplets aria-hidden className="size-4 text-diaper" />
            <span>{copy.wet}</span>
          </button>
          <div className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl border border-feed/30 bg-feed-tint px-1 text-xs font-bold text-feed-ink">
            <Heart aria-hidden className="size-4 text-feed" />
            <span>{copy.breast}</span>
          </div>
        </div>

        {/* Interactive bottle presets */}
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {copy.presets.map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => triggerFeed(amount)}
              className="flex min-h-11 items-center justify-center gap-1 rounded-2xl border border-feed/30 bg-feed-tint px-2 text-sm font-extrabold text-feed-ink transition active:scale-[0.96]"
            >
              <Milk aria-hidden className="size-3.5 text-feed" />
              {amount}
            </button>
          ))}
        </div>

        {/* Mini toast feedback */}
        <div role="status" className="mt-2.5 flex min-h-8 items-center justify-center">
          {toast ? (
            <span
              key={toast + pulseKey + String(sleeping)}
              className="animate-pop inline-flex items-center gap-1.5 rounded-full bg-fg px-3 py-1 text-xs font-bold text-bg"
            >
              <Check aria-hidden className="size-3.5" />
              {toast}
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-muted">{LANDING_COPY[locale].tryHint}</span>
          )}
        </div>
      </div>
    </div>
  );
}
