"use client";

import { useApp } from "@/components/app-context";
import { Segmented, Sheet, Switch } from "@/components/ui";
import { setSetting } from "@/db/settings";
import type { HomeTracker } from "@/db/types";
import { useT } from "@/i18n";
import { DIAPER_INTERVALS, HOME_TRACKERS, NAP_WINDOWS, normalizeTrackers, toggleTracker } from "./trackers";

const hours = (min: number) => `${min / 60}h`;

/** Switches for the Home trackers (1 to 3) plus the interval each one counts toward. */
export function TrackersEditor() {
  const { settings } = useApp();
  const t = useT();
  const active = normalizeTrackers(settings.homeTrackers);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{t("tracker.customizeHint")}</p>
      {HOME_TRACKERS.map((id: HomeTracker) => (
        <div key={id} className="flex items-center justify-between gap-3 rounded-2xl bg-surface2 p-3">
          <p className="text-sm font-semibold">{t(`tracker.${id}`)}</p>
          <Switch
            checked={active.includes(id)}
            onChange={(on) => void setSetting("homeTrackers", toggleTracker(active, id, on))}
            label={t(`tracker.${id}`)}
          />
        </div>
      ))}
      {active.includes("diaper") && (
        <Segmented
          label={t("tracker.diaperEvery")}
          value={settings.diaperIntervalMin}
          onChange={(v) => void setSetting("diaperIntervalMin", v)}
          options={DIAPER_INTERVALS.map((m) => ({ value: m as number, label: hours(m) }))}
        />
      )}
      {active.includes("nap") && (
        <>
          <Segmented
            label={t("tracker.napWindow")}
            value={settings.napWindowMin}
            onChange={(v) => void setSetting("napWindowMin", v)}
            options={NAP_WINDOWS.map((m) => ({ value: m as number, label: m === 0 ? t("tracker.auto") : hours(m) }))}
          />
          <p className="text-xs text-muted">{t("tracker.napAutoHint")}</p>
        </>
      )}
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
