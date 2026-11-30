"use client";

import { useState } from "react";
import { useApp } from "@/components/app-context";
import { Button, Field, Sheet, inputClass, useToast } from "@/components/ui";
import type { Milestone } from "@/db/types";
import { useLocale, useT } from "@/i18n";
import { trackFeature } from "@/lib/telemetry";
import { toDateInput } from "@/lib/time";
import type { MilestoneTemplate } from "./data";
import { saveMilestoneDetails } from "./repo";

interface Props {
  open: boolean;
  onClose: () => void;
  template: MilestoneTemplate | null;
  record?: Milestone;
}

function MilestoneForm({ onClose, template, record }: { onClose: () => void; template: MilestoneTemplate; record?: Milestone }) {
  const { baby } = useApp();
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const [today] = useState(() => toDateInput(Date.now()));
  const [achievedOn, setAchievedOn] = useState(record?.achievedOn ?? today);
  const [note, setNote] = useState(record?.note ?? "");

  async function save(clearDate = false) {
    const nextDate = clearDate ? undefined : achievedOn || today;
    await saveMilestoneDetails(baby.id, template.code, { achievedOn: nextDate, note });
    if (nextDate && !record?.achievedOn) trackFeature("milestone_logged");
    toast.show({ message: t("milestone.saved") });
    onClose();
  }

  return (
    <>
      <p className="text-base font-bold leading-snug">{template[locale]}</p>

      <Field label={t("milestone.dateLabel")}>
        {(id) => (
          <input
            id={id}
            type="date"
            className={inputClass}
            value={achievedOn}
            max={today}
            onChange={(e) => setAchievedOn(e.target.value)}
          />
        )}
      </Field>

      <Field label={t("common.note")}>
        {(id) => (
          <input
            id={id}
            className={inputClass}
            value={note}
            maxLength={280}
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>

      <div className="flex flex-col gap-2">
        <Button variant="primary" size="lg" onClick={() => void save(false)}>
          {record?.achievedOn ? t("common.save") : t("milestone.markAchieved")}
        </Button>
        {record?.achievedOn && (
          <Button variant="secondary" onClick={() => void save(true)}>
            {t("milestone.markNotYet")}
          </Button>
        )}
      </div>
    </>
  );
}

export function MilestoneSheet({ open, onClose, template, record }: Props) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} title={t("milestone.editTitle")}>
      {template && <MilestoneForm onClose={onClose} template={template} record={record} />}
    </Sheet>
  );
}
