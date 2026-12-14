"use client";

import { useApp } from "@/components/app-context";
import { Hero } from "@/features/home/hero";
import { BathCard } from "@/features/bath/bath-card";
import { QuickActions } from "@/features/feeding/quick-actions";
import { TodayTimeline } from "@/features/feeding/timeline";
import { useRecent } from "@/features/feeding/use-recent";
import { BackupNudge, InstallHint } from "@/features/nudges";
import { TimersCard } from "@/features/timers/timers-card";
import { VitaminDCard } from "@/features/vitamind/vitamin-d-card";
import { useT } from "@/i18n";

export default function HomePage() {
  const t = useT();
  const { settings } = useApp();
  const { feedings, diapers, sleeps, medications, baths, summary, now } = useRecent(8);
  const ready = summary && feedings && diapers && sleeps && medications && baths;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-5">
        <Hero />
        <TimersCard />
        <QuickActions />
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        {ready ? (
          <>
            <VitaminDCard medications={medications} now={now} />
            <BathCard baths={baths} now={now} />
            {settings.showToday && (
              <TodayTimeline
                feedings={feedings}
                diapers={diapers}
                sleeps={sleeps}
                medications={medications}
                baths={baths}
                dayStart={summary[summary.length - 1].start}
              />
            )}
          </>
        ) : (
          <div className="h-40" aria-label={t("common.loading")} />
        )}
      </div>
      <div className="flex flex-col gap-4 lg:col-span-2">
        <BackupNudge />
        <InstallHint />
      </div>
    </div>
  );
}
