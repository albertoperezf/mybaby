"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { useApp } from "@/components/app-context";
import { Button, Segmented, Sheet, Switch } from "@/components/ui";
import { setSetting } from "@/db/settings";
import type { HomeTracker } from "@/db/types";
import { BATH_INTERVALS } from "@/features/bath/logic";
import { useT } from "@/i18n";
import { DIAPER_INTERVALS, HOME_TRACKERS, MAX_TRACKERS, NAP_WINDOWS, normalizeTrackers, toggleTracker } from "./trackers";

const hours = (min: number) => `${min / 60}h`;

const PHONE = "(max-width: 480px)";
const subscribePhone = (cb: () => void) => {
  const media = window.matchMedia(PHONE);
  media.addEventListener("change", cb);
  return () => media.removeEventListener("change", cb);
};

/** Switches for the Home trackers (1 to 3) plus the interval each one counts toward. */
export function TrackersEditor() {
  const { settings } = useApp();
  const t = useT();
  const active = normalizeTrackers(settings.homeTrackers);
  const narrow = useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE).matches, () => false);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <p className="text-xs font-semibold text-muted">{t("tracker.layout")}</p>
        <Segmented
          label={t("tracker.layout")}
          value={settings.heroLayout}
          onChange={(v) => void setSetting("heroLayout", v)}
          options={[
            { value: "rings", label: t("tracker.layoutRings") },
            { value: "compact", label: t("tracker.layoutCompact") },
          ]}
        />
      </div>
      {settings.heroLayout === "rings" && active.length === MAX_TRACKERS && narrow && (
        <div className="flex flex-col gap-2 rounded-2xl border border-line p-3">
          <p className="text-sm">{t("tracker.compactTip")}</p>
          <Button className="self-start !min-h-11 !text-sm" onClick={() => void setSetting("heroLayout", "compact")}>
            {t("tracker.useCompact")}
          </Button>
        </div>
      )}
      <p className="text-sm text-muted">{t("tracker.customizeHint")}</p>
      {HOME_TRACKERS.map((id: HomeTracker) => {
        const on = active.includes(id);
        const full = !on && active.length >= MAX_TRACKERS;
        return (
          <div key={id} className="flex flex-col gap-3 rounded-2xl bg-surface2 p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{t(`tracker.${id}`)}</p>
                {full && <p className="text-xs text-muted">{t("tracker.maxThree")}</p>}
              </div>
              <Switch
                checked={on}
                disabled={(on && active.length === 1) || full}
                onChange={(next) => void setSetting("homeTrackers", toggleTracker(active, id, next))}
                label={t(`tracker.${id}`)}
              />
            </div>
            {on && id === "bath" && (
              <Option label={t("tracker.bathEvery")}>
                <Segmented
                  className="!bg-surface"
                  label={t("tracker.bathEvery")}
                  value={settings.bathIntervalDays}
                  onChange={(v) => void setSetting("bathIntervalDays", v)}
                  options={BATH_INTERVALS.map((n) => ({ value: n as number, label: t("tracker.everyDays", { n }) }))}
                />
              </Option>
            )}
            {on && id === "diaper" && (
              <Option label={t("tracker.diaperEvery")}>
                <Segmented
                  className="!bg-surface"
                  label={t("tracker.diaperEvery")}
                  value={settings.diaperIntervalMin}
                  onChange={(v) => void setSetting("diaperIntervalMin", v)}
                  options={DIAPER_INTERVALS.map((m) => ({ value: m as number, label: hours(m) }))}
                />
              </Option>
            )}
            {on && id === "nap" && (
              <Option label={t("tracker.napWindow")} hint={t("tracker.napAutoHint")}>
                <Segmented
                  className="!bg-surface"
                  label={t("tracker.napWindow")}
                  value={settings.napWindowMin}
                  onChange={(v) => void setSetting("napWindowMin", v)}
                  options={NAP_WINDOWS.map((m) => ({ value: m as number, label: m === 0 ? t("tracker.auto") : hours(m) }))}
                />
              </Option>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** A setting that belongs to the tracker card it sits in. */
function Option({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 border-t border-line pt-3">
      <p className="text-xs font-semibold text-muted">{label}</p>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function TrackersSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} title={t("tracker.customizeTitle")}>
      <TrackersEditor />
    </Sheet>
  );
}
