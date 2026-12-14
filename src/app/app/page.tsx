"use client";

import type { ReactNode } from "react";
import { useApp } from "@/components/app-context";
import type { HomeSection } from "@/db/types";
import { QuickActions } from "@/features/feeding/quick-actions";
import { TodayTimeline } from "@/features/feeding/timeline";
import { useRecent } from "@/features/feeding/use-recent";
import { DailyCareCard } from "@/features/home/daily-care";
import { Hero } from "@/features/home/hero";
import { normalizeOrder } from "@/features/home/sections";
import { BackupNudge, InstallHint } from "@/features/nudges";
import { TimersCard } from "@/features/timers/timers-card";

export default function HomePage() {
  const { settings } = useApp();
  const { feedings, diapers, sleeps, medications, baths, summary, now } = useRecent(8);
  const ready = summary && feedings && diapers && sleeps && medications && baths;

  const sections: Record<HomeSection, ReactNode> = {
    timers: <TimersCard />,
    oneTap: <QuickActions />,
    care: ready ? <DailyCareCard medications={medications} baths={baths} now={now} /> : null,
    today:
      ready && settings.showToday ? (
        <TodayTimeline
          feedings={feedings}
          diapers={diapers}
          sleeps={sleeps}
          medications={medications}
          baths={baths}
          dayStart={summary[summary.length - 1].start}
        />
      ) : null,
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Two balanced columns on wide screens that still read top to bottom, in the order chosen in Settings. */}
      <div className="lg:columns-2 lg:gap-5 [&>*]:mb-5 [&>*]:break-inside-avoid [&>*:last-child]:mb-0">
        <Hero />
        {normalizeOrder(settings.homeOrder).map((id) =>
          sections[id] ? (
            <div key={id} className="empty:hidden">
              {sections[id]}
            </div>
          ) : null,
        )}
      </div>
      <div className="flex flex-col gap-4">
        <BackupNudge />
        <InstallHint />
      </div>
    </div>
  );
}
