"use client";

import { Plus } from "lucide-react";
import { useMemo } from "react";
import { useApp } from "@/components/app-context";
import { HealthTabs } from "@/components/health-tabs";
import { Button, Card, PageTitle, SectionTitle } from "@/components/ui";
import { useSolids } from "@/db/hooks";
import type { SolidReaction } from "@/db/types";
import { ALLERGENS, allergenStatuses, summarizeFoods } from "@/features/foods/logic";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { formatDate, toDateInput } from "@/lib/time";

function ReactionTag({ reaction }: { reaction?: SolidReaction }) {
  const t = useT();
  if (!reaction || reaction === "none") return null;
  return (
    <span className={reaction === "concerning" ? "font-bold text-danger" : "font-semibold text-warn"}>
      {t("food.reaction")}: {t(`food.reaction.${reaction}` as MessageKey)}
    </span>
  );
}

export default function FoodsPage() {
  const { baby, openQuickLog } = useApp();
  const t = useT();
  const locale = useLocale();
  const solids = useSolids(baby.id);

  const statuses = useMemo(() => allergenStatuses(solids ?? []), [solids]);
  const foods = useMemo(() => summarizeFoods(solids ?? []), [solids]);
  const date = (ts: number) => formatDate(toDateInput(ts), locale);

  return (
    <div>
      <HealthTabs />
      <PageTitle
        action={
          <Button variant="primary" onClick={() => openQuickLog({ solid: true })}>
            <Plus aria-hidden className="size-5" />
            {t("foods.add")}
          </Button>
        }
      >
        {t("nav.foods")}
      </PageTitle>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <SectionTitle>{t("foods.allergens")}</SectionTitle>
          <p className="text-sm text-muted">{t("foods.allergensHint")}</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {statuses.map((s) => (
              <li key={s.allergen.id} className="flex flex-col gap-0.5 rounded-2xl bg-surface2 p-3">
                <span className="text-sm font-bold">{locale === "es" ? s.allergen.es : s.allergen.en}</span>
                {s.firstAt === undefined ? (
                  <span className="text-xs text-muted">{t("foods.notYet")}</span>
                ) : (
                  <>
                    <span className="text-xs font-semibold text-feed-ink">{t("foods.introduced", { date: date(s.firstAt) })}</span>
                    <span className="text-xs">
                      <ReactionTag reaction={s.worst} />
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Card>

        <Card className="flex flex-col gap-3">
          <SectionTitle>{t("foods.tried")}</SectionTitle>
          {solids && foods.length === 0 && <p className="text-muted">{t("foods.empty")}</p>}
          <ul className="flex flex-col gap-2">
            {foods.map((f) => (
              <li key={f.key} className="flex flex-col gap-0.5 rounded-2xl bg-surface2 p-3">
                <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-bold">
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">{f.name}</span>
                  <span className="text-xs font-semibold text-muted">{f.times === 1 ? t("foods.timesOne") : t("foods.timesMany", { n: f.times })}</span>
                </p>
                <p className="text-xs text-muted">{t("foods.firstLast", { first: date(f.firstAt), last: date(f.lastAt) })}</p>
                {f.allergens.length > 0 && (
                  <p className="text-xs font-semibold">
                    {f.allergens.map((id) => ALLERGENS.find((a) => a.id === id)).map((a) => (a ? (locale === "es" ? a.es : a.en) : "")).join(", ")}
                  </p>
                )}
                <p className="text-xs">
                  <ReactionTag reaction={f.worst} />
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <p className="mt-4 text-xs text-muted">{t("foods.disclaimer")}</p>
    </div>
  );
}
