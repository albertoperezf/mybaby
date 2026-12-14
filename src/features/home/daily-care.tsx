"use client";

import { useId } from "react";
import { useApp } from "@/components/app-context";
import { Card, SectionTitle } from "@/components/ui";
import type { Bath, Medication } from "@/db/types";
import { BathRow } from "@/features/bath/bath-row";
import { shouldShowVitaminD } from "@/features/vitamind/logic";
import { VitaminDRow } from "@/features/vitamind/vitamin-d-row";
import { useT } from "@/i18n";
import { toDateInput } from "@/lib/time";

/** Daily routines (Vitamin D, bath) as one slim card: one row each, details behind a button. */
export function DailyCareCard({ medications, baths, now }: { medications: Medication[]; baths: Bath[]; now: number }) {
  const { baby, settings } = useApp();
  const t = useT();
  const titleId = useId();
  const vitD = shouldShowVitaminD(baby, toDateInput(now));
  const bath = settings.showBathCard;
  if (!vitD && !bath) return null;

  return (
    <Card role="region" aria-labelledby={titleId} className="flex flex-col !py-3">
      <SectionTitle id={titleId}>{t("care.title")}</SectionTitle>
      <div className="flex flex-col divide-y divide-line">
        {vitD && (
          <div className="empty:hidden">
            <VitaminDRow medications={medications} now={now} />
          </div>
        )}
        {bath && (
          <div className="empty:hidden">
            <BathRow baths={baths} now={now} />
          </div>
        )}
      </div>
    </Card>
  );
}
