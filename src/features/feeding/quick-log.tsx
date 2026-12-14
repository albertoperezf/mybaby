"use client";

import clsx from "clsx";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { BottleIcon, DiaperIcon, bottleFillLevel } from "@/components/activity-icons";
import { useApp, type QuickTab } from "@/components/app-context";
import { Button, Expand, Field, Segmented, Sheet, Switch, inputClass } from "@/components/ui";
import { db } from "@/db/schema";
import { useLastBath, useLastBreastSide, useRecentAmounts, useSolids } from "@/db/hooks";
import { updateBath, updateDiaper, updateFeeding, updateSleep } from "@/db/repo";
import {
  BATH_MOODS,
  BATH_PRODUCTS,
  BATH_SKIN,
  BATH_TYPES,
  type Bath,
  type BathMood,
  type BathProduct,
  type BathSkin,
  type BathType,
  type Diaper,
  type DiaperType,
  type Feeding,
  type FeedingKind,
  type ID,
  type MilkType,
  type Sleep,
  type SolidReaction,
  type StoolColor,
  type StoolConsistency,
} from "@/db/types";
import { BATH_DURATIONS, CORD_DAYS, defaultBathType } from "@/features/bath/logic";
import { rescheduleFeedingReminder } from "@/features/reminders/actions";
import { foodKey, foodSuggestions } from "@/features/foods/logic";
import { buildFeedingPresets } from "./presets";
import { suggestedBreastSide } from "./sides";
import { useLogging } from "./use-logging";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { toMl, volumeNumber } from "@/lib/units";
import { MIN, fromLocalInput, toDateInput, toLocalInput } from "@/lib/time";
import { ageInDays } from "@/lib/who";

const OFFSETS = [0, 5, 15, 30] as const;

type When = { offsetMin: number } | { custom: string };
const resolveAt = (w: When) => ("custom" in w ? fromLocalInput(w.custom) || Date.now() : Date.now() - w.offsetMin * MIN);
/** A minute of slack so "now" on a slightly fast clock still counts. */
const inFuture = (at: number) => at > Date.now() + MIN;
/** Same limits as the backup/sync schema, so nothing saved here is later rejected on import or sync. */
const MAX_ML = 2000;
const MAX_DURATION_SEC = 6 * 60 * 60;

function WhenPicker({ value, onChange }: { value: When; onChange: (w: When) => void }) {
  const t = useT();
  const isCustom = "custom" in value;
  const [latest] = useState(() => toLocalInput(Date.now()));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{t("quick.when")}</legend>
      <div className="flex flex-wrap gap-2">
        {OFFSETS.map((m) => {
          const active = !isCustom && value.offsetMin === m;
          return (
            <button
              key={m}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ offsetMin: m })}
              className={clsx(
                "min-h-11 rounded-full border px-4 text-sm font-medium",
                active ? "border-primary bg-primary text-primary-fg" : "border-line bg-surface2",
              )}
            >
              {m === 0 ? t("quick.now") : t("quick.minAgo", { n: m })}
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={isCustom}
          onClick={() => onChange({ custom: toLocalInput(Date.now()) })}
          className={clsx(
            "min-h-11 rounded-full border px-4 text-sm font-medium",
            isCustom ? "border-primary bg-primary text-primary-fg" : "border-line bg-surface2",
          )}
        >
          {t("quick.custom")}
        </button>
      </div>
      {isCustom && (
        <input
          type="datetime-local"
          aria-label={t("quick.when")}
          className={inputClass}
          value={value.custom}
          max={latest}
          onChange={(e) => onChange({ custom: e.target.value })}
        />
      )}
    </fieldset>
  );
}

function BabyChips({ selected, onChange }: { selected: ID[]; onChange: (ids: ID[]) => void }) {
  const { babies } = useApp();
  const t = useT();
  if (babies.length < 2) return null;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{t("quick.for")}</legend>
      <div className="flex flex-wrap gap-2">
        {babies.map((b) => {
          const active = selected.includes(b.id);
          return (
            <button
              key={b.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                const next = active ? selected.filter((id) => id !== b.id) : [...selected, b.id];
                if (next.length > 0) onChange(next);
              }}
              className={clsx(
                "min-h-11 rounded-full border px-4 text-sm font-medium",
                active ? "border-primary bg-primary text-primary-fg" : "border-line bg-surface2",
              )}
            >
              {b.name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

interface Props {
  open: boolean;
  onClose: () => void;
  initialTab: QuickTab;
  editFeedingId?: ID;
  editSleepId?: ID;
  editDiaperId?: ID;
  editBathId?: ID;
  /** Start the feed tab on solid food. */
  solid?: boolean;
}

const COLORS: StoolColor[] = ["yellow", "green", "brown", "black", "red", "white"];
const CONSISTENCIES: StoolConsistency[] = ["runny", "soft", "formed", "hard"];

/** Optional chips: tapping the selected one clears it. */
function ChipGroup<T extends string>({ label, value, options, onChange }: { label: string; value: T | ""; options: { value: T; label: string }[]; onChange: (v: T | "") => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active = value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active ? "" : o.value)}
              className={clsx(
                "min-h-11 rounded-full border px-4 text-sm font-medium",
                active ? "border-primary bg-primary text-primary-fg" : "border-line bg-surface2",
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function QuickLogForm({
  onClose,
  initialTab,
  editing: feeding,
  editingSleep: sleep,
  editingDiaper: diaper,
  editingBath: bath,
  lastBathType,
  solid = false,
}: {
  onClose: () => void;
  initialTab: QuickTab;
  editing?: Feeding;
  editingSleep?: Sleep;
  editingDiaper?: Diaper;
  editingBath?: Bath;
  lastBathType?: BathType;
  solid?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const { baby, settings } = useApp();
  const { logFeeding: addFeeding, logDiaper: addDiaper, logSleep: addSleep, logBath: addBath } = useLogging();
  const unit = settings.volumeUnit;
  const recent = useRecentAmounts(baby.id);
  const solids = useSolids(baby.id);
  const suggestedSide = suggestedBreastSide(useLastBreastSide(baby.id));
  const editFeedingId = feeding?.id;
  const editSleepId = sleep?.id;
  const editDiaperId = diaper?.id;
  const editUnit = feeding?.enteredUnit ?? unit;

  // The sheet unmounts this form when closed, so state starts fresh from `feeding` / `sleep` on every open.
  const [tab, setTab] = useState<QuickTab>(sleep ? "sleep" : diaper ? "diaper" : bath ? "bath" : initialTab);
  const [feedKind, setFeedKind] = useState<FeedingKind>(feeding ? feeding.kind : solid ? "solid" : "bottle");
  const [when, setWhen] = useState<When>(feeding || diaper || bath ? { custom: toLocalInput((feeding ?? diaper ?? bath)!.at) } : { offsetMin: 0 });
  const [targets, setTargets] = useState<ID[]>([baby.id]);
  const [amount, setAmount] = useState(feeding?.amountMl !== undefined ? String(volumeNumber(feeding.amountMl, editUnit)) : "");
  const [formUnit, setFormUnit] = useState<"oz" | "ml">(editUnit);
  const [milk, setMilk] = useState<MilkType | "">(feeding ? (feeding.milk ?? "") : settings.defaultMilk);
  const [side, setSide] = useState<"left" | "right" | "both">(feeding?.side ?? "both");
  const [durationMin, setDurationMin] = useState(
    feeding?.durationSec ? String(Math.max(1, Math.round(feeding.durationSec / 60))) : "15",
  );
  const [note, setNote] = useState(feeding?.note ?? sleep?.note ?? diaper?.note ?? bath?.note ?? "");
  const [showMore, setShowMore] = useState(Boolean(feeding));
  const [food, setFood] = useState(feeding?.food ?? "");
  const [firstTime, setFirstTime] = useState(feeding?.firstTime ?? false);
  const [reaction, setReaction] = useState<SolidReaction>(feeding?.reaction ?? "none");
  const [diaperType, setDiaperType] = useState<DiaperType>(diaper?.type ?? "wet");
  const [color, setColor] = useState<StoolColor | "">(diaper?.color ?? "");
  const [consistency, setConsistency] = useState<StoolConsistency | "">(diaper?.consistency ?? "");
  const [rash, setRash] = useState(diaper?.rash ?? false);
  const [showDiaperMore, setShowDiaperMore] = useState(Boolean(diaper?.color || diaper?.consistency || diaper?.rash));

  const [ageDays] = useState(() => ageInDays(baby.birthDate, toDateInput(Date.now())));
  const [bathType, setBathType] = useState<BathType>(bath?.type ?? defaultBathType(ageDays, lastBathType, settings.defaultBathType));
  const [bathMinutes, setBathMinutes] = useState<string>(bath?.durationMin ? String(bath.durationMin) : "");
  const [hairWashed, setHairWashed] = useState(bath?.hairWashed ?? false);
  const [products, setProducts] = useState<BathProduct[]>(bath?.products ?? []);
  const [skin, setSkin] = useState<BathSkin[]>(bath?.skin ?? []);
  const [mood, setMood] = useState<BathMood | "">(bath?.mood ?? "");
  const [showBathMore, setShowBathMore] = useState(Boolean(bath?.products?.length || bath?.skin?.length || bath?.mood));

  const [sleepStart, setSleepStart] = useState(() => toLocalInput(sleep?.startedAt ?? Date.now() - 30 * MIN));
  const [sleepEnd, setSleepEnd] = useState(() => toLocalInput(sleep?.endedAt ?? Date.now()));
  const [sleepError, setSleepError] = useState("");
  const [formError, setFormError] = useState("");
  const [latest] = useState(() => toLocalInput(Date.now()));

  const editing = Boolean(feeding || sleep || diaper || bath);

  /** Returns the entry time, or null after showing why it can't be saved. */
  function checkedAt(): number | null {
    const at = resolveAt(when);
    if (inFuture(at)) {
      setFormError(t("quick.notFuture"));
      return null;
    }
    setFormError("");
    return at;
  }

  const presets = useMemo(() => buildFeedingPresets(recent ?? [], unit, 4, 3), [recent, unit]);
  const foodOptions = useMemo(() => foodSuggestions(solids ?? [], locale), [solids, locale]);
  const isNewFood =
    solids !== undefined &&
    food.trim() !== "" &&
    !solids.some((s) => s.id !== editFeedingId && s.food && foodKey(s.food) === foodKey(food));

  async function saveSolid() {
    const at = checkedAt();
    if (at === null) return;
    const payload = {
      at,
      kind: "solid" as const,
      food: food.trim(),
      firstTime: firstTime || isNewFood || undefined,
      reaction,
      note: note.trim() || undefined,
      amountMl: undefined,
      enteredUnit: undefined,
      milk: undefined,
      side: undefined,
      durationSec: undefined,
    };
    if (editFeedingId) {
      await updateFeeding(editFeedingId, payload);
      onClose();
      return;
    }
    onClose();
    await addFeeding(targets, payload);
  }

  const stool = diaperType === "dirty" || diaperType === "both";
  const diaperDetails = (type: DiaperType = diaperType) => ({
    color: type === "dirty" || type === "both" ? color || undefined : undefined,
    consistency: type === "dirty" || type === "both" ? consistency || undefined : undefined,
    rash: rash || undefined,
  });

  async function saveDiaper() {
    if (!editDiaperId) return;
    const at = checkedAt();
    if (at === null) return;
    await updateDiaper(editDiaperId, { at, type: diaperType, note: note.trim() || undefined, ...diaperDetails() });
    onClose();
  }

  async function logFeeding(ml: number | undefined, enteredUnit: "oz" | "ml") {
    const at = checkedAt();
    if (at === null) return;
    const parsedDur = Number(durationMin.replace(",", "."));
    const durationSec =
      feedKind !== "bottle" && Number.isFinite(parsedDur) && parsedDur > 0 ? Math.round(parsedDur * 60) : undefined;
    if ((ml !== undefined && ml > MAX_ML) || (durationSec !== undefined && durationSec > MAX_DURATION_SEC)) {
      setFormError(t("quick.tooLarge"));
      return;
    }
    const resolvedMilk = feedKind === "bottle" ? milk || undefined : "breastmilk";
    const resolvedSide = feedKind === "bottle" ? undefined : side;

    if (editFeedingId) {
      await updateFeeding(editFeedingId, {
        at,
        kind: feedKind,
        amountMl: feedKind === "breast" ? undefined : ml,
        enteredUnit: feedKind === "breast" ? undefined : enteredUnit,
        milk: resolvedMilk,
        side: resolvedSide,
        durationSec,
        note: note.trim() || undefined,
      });
      await rescheduleFeedingReminder(baby.id);
      onClose();
      return;
    }
    onClose();
    await addFeeding(targets, {
      at,
      kind: feedKind,
      amountMl: feedKind === "breast" ? undefined : ml,
      enteredUnit: feedKind === "breast" ? undefined : enteredUnit,
      milk: resolvedMilk,
      side: resolvedSide,
      durationSec,
      note: note.trim() || undefined,
    });
  }

  async function logDiaper(type: DiaperType) {
    const at = checkedAt();
    if (at === null) return;
    onClose();
    await addDiaper(targets, type, at, note.trim() || undefined, diaperDetails(type));
  }

  async function saveBath() {
    const at = checkedAt();
    if (at === null) return;
    const input = {
      at,
      type: bathType,
      durationMin: bathMinutes ? Number(bathMinutes) : undefined,
      hairWashed: hairWashed || undefined,
      products: products.length ? products : undefined,
      skin: skin.length ? skin : undefined,
      mood: mood || undefined,
      note: note.trim() || undefined,
    };
    if (bath) {
      await updateBath(bath.id, input);
      onClose();
      return;
    }
    onClose();
    await addBath(targets, input);
  }

  async function saveSleep() {
    const startedAt = fromLocalInput(sleepStart);
    const endedAt = fromLocalInput(sleepEnd);
    if (!startedAt || !endedAt || endedAt <= startedAt) {
      setSleepError(t("timer.sleepInvalid"));
      return;
    }
    if (inFuture(endedAt)) {
      setSleepError(t("quick.notFuture"));
      return;
    }
    setSleepError("");
    if (editSleepId) {
      await updateSleep(editSleepId, { startedAt, endedAt, note: note.trim() || undefined });
      onClose();
      return;
    }
    onClose();
    await addSleep(targets, { startedAt, endedAt, note: note.trim() || undefined });
  }

  const parsedAmount = Number(amount.replace(",", "."));
  const hasAmount = amount.trim() !== "" && Number.isFinite(parsedAmount) && parsedAmount > 0;
  const parsedDur = Number(durationMin.replace(",", "."));
  const hasDur = durationMin.trim() !== "" && Number.isFinite(parsedDur) && parsedDur > 0;

  return (
    <>
      {!editing && (
        <Segmented
          label={t("quick.title")}
          value={tab}
          onChange={setTab}
          options={[
            { value: "feed", label: t("quick.feed") },
            { value: "diaper", label: t("quick.diaper") },
            { value: "sleep", label: t("quick.sleep") },
            { value: "bath", label: t("quick.bath") },
          ]}
        />
      )}

      {!editing && <BabyChips selected={targets} onChange={setTargets} />}

      {tab === "feed" ? (
        <>
          <Segmented
            label={t("quick.feedKind")}
            value={feedKind}
            onChange={setFeedKind}
            options={[
              { value: "bottle" as FeedingKind, label: t("timer.bottle") },
              ...(settings.showBreastPump || feedKind === "breast" || feedKind === "pump"
                ? [
                    { value: "breast" as FeedingKind, label: t("timer.breast") },
                    { value: "pump" as FeedingKind, label: t("timer.pump") },
                  ]
                : []),
              { value: "solid" as FeedingKind, label: t("quick.solids") },
            ]}
          />

          {feedKind === "solid" ? (
            <>
              <Field label={t("food.name")}>
                {(id) => (
                  <>
                    <input
                      id={id}
                      list={`${id}-foods`}
                      className={inputClass}
                      value={food}
                      maxLength={80}
                      autoComplete="off"
                      placeholder={t("food.placeholder")}
                      onChange={(e) => setFood(e.target.value)}
                    />
                    <datalist id={`${id}-foods`}>
                      {foodOptions.map((f) => (
                        <option key={f} value={f} />
                      ))}
                    </datalist>
                  </>
                )}
              </Field>
              {isNewFood && <p className="text-sm font-semibold text-primary">{t("food.newFood")}</p>}
              {!isNewFood && (
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface2 p-3">
                  <p className="text-sm font-semibold">{t("food.firstTime")}</p>
                  <Switch checked={firstTime} onChange={setFirstTime} label={t("food.firstTime")} />
                </div>
              )}
              <Segmented
                label={t("food.reaction")}
                value={reaction}
                onChange={setReaction}
                options={[
                  { value: "none" as SolidReaction, label: t("food.reaction.none") },
                  { value: "mild" as SolidReaction, label: t("food.reaction.mild") },
                  { value: "concerning" as SolidReaction, label: t("food.reaction.concerning") },
                ]}
              />
              <WhenPicker value={when} onChange={setWhen} />
              <Field label={t("common.note")}>
                {(id) => <input id={id} className={inputClass} value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} />}
              </Field>
              <Button variant="primary" size="lg" disabled={food.trim() === ""} onClick={saveSolid}>
                {editing ? t("common.save") : t("food.log")}
              </Button>
            </>
          ) : feedKind === "bottle" ? (
            <>
              {!editing && (
                <div>
                  <p className="mb-2 text-sm font-medium">{t("quick.tapToLog")}</p>
                  <div className="grid grid-cols-4 gap-2">
                    {presets.map((p) => (
                      <Button
                        key={p.value}
                        variant={p.isLast ? "primary" : "secondary"}
                        size="lg"
                        className="flex-col !px-1 !text-sm leading-tight"
                        onClick={() => logFeeding(p.ml, unit)}
                      >
                        <BottleIcon level={bottleFillLevel(p.ml)} className="size-6" />
                        <span>{p.isLast ? `${t("quick.last")} ${p.label}` : p.label}</span>
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              <Field label={editing ? t("quick.amount") : t("quick.otherAmount")}>
                {(id) => (
                  <div className="flex gap-2">
                    <input
                      id={id}
                      inputMode="decimal"
                      className={inputClass}
                      value={amount}
                      placeholder={formUnit === "oz" ? "3.5" : "100"}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                    <Segmented
                      label={t("settings.volumeUnit")}
                      value={formUnit}
                      onChange={setFormUnit}
                      options={[
                        { value: "oz", label: "oz" },
                        { value: "ml", label: "ml" },
                      ]}
                      className="w-32 shrink-0"
                    />
                  </div>
                )}
              </Field>

              <WhenPicker value={when} onChange={setWhen} />

              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-2 self-start rounded-xl border border-line bg-surface2 px-3.5 text-sm font-semibold text-fg transition active:scale-[0.98]"
                aria-expanded={showMore}
                onClick={() => setShowMore((v) => !v)}
              >
                {t("quick.moreOptions")}
                {milk && !showMore && <span className="font-normal text-muted">· {t(`quick.${milk}`)}</span>}
                {showMore ? <ChevronUp aria-hidden className="size-4 text-muted" /> : <ChevronDown aria-hidden className="size-4 text-muted" />}
              </button>
              {showMore && (
                <Expand className="flex flex-col gap-3">
                  <Segmented
                    label={t("quick.milkType")}
                    value={milk}
                    onChange={(v) => setMilk(v === milk ? "" : v)}
                    options={[
                      { value: "formula", label: t("quick.formula") },
                      { value: "breastmilk", label: t("quick.breastmilk") },
                      { value: "mixed", label: t("quick.mixed") },
                    ]}
                  />
                  <Field label={t("common.note")}>
                    {(id) => <input id={id} className={inputClass} value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} />}
                  </Field>
                </Expand>
              )}

              <Button
                variant="primary"
                size="lg"
                disabled={editing ? false : !hasAmount}
                onClick={() => logFeeding(hasAmount ? toMl(parsedAmount, formUnit) : undefined, formUnit)}
              >
                {editing ? t("common.save") : t("quick.logFeeding")}
              </Button>
              {!editing && !hasAmount && (
                <Button variant="secondary" onClick={() => logFeeding(undefined, unit)}>
                  {t("quick.logNoAmount")}
                </Button>
              )}
            </>
          ) : (
            <>
              <Segmented
                label={t("timer.side")}
                value={side}
                onChange={setSide}
                options={[
                  { value: "left", label: t("timer.left") },
                  { value: "right", label: t("timer.right") },
                  { value: "both", label: t("timer.both") },
                ]}
              />
              {suggestedSide && !editing && (
                <p className="-mt-1 text-xs text-muted">
                  {t("timer.sideHint", {
                    next: t(suggestedSide === "left" ? "timer.left" : "timer.right"),
                    last: t(suggestedSide === "left" ? "timer.right" : "timer.left"),
                  })}
                </p>
              )}
              <Field label={t("timer.durationMin")}>
                {(id) => (
                  <input
                    id={id}
                    inputMode="decimal"
                    className={inputClass}
                    value={durationMin}
                    onChange={(e) => setDurationMin(e.target.value)}
                  />
                )}
              </Field>
              {feedKind === "pump" && (
                <Field label={t("timer.pumpAmount")}>
                  {(id) => (
                    <div className="flex gap-2">
                      <input
                        id={id}
                        inputMode="decimal"
                        className={inputClass}
                        value={amount}
                        placeholder={formUnit === "oz" ? "3.5" : "100"}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                      <Segmented
                        label={t("settings.volumeUnit")}
                        value={formUnit}
                        onChange={setFormUnit}
                        options={[
                          { value: "oz", label: "oz" },
                          { value: "ml", label: "ml" },
                        ]}
                        className="w-32 shrink-0"
                      />
                    </div>
                  )}
                </Field>
              )}
              <WhenPicker value={when} onChange={setWhen} />
              <Field label={t("common.note")}>
                {(id) => <input id={id} className={inputClass} value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} />}
              </Field>
              <Button
                variant="primary"
                size="lg"
                disabled={!hasDur && !(feedKind === "pump" && hasAmount)}
                onClick={() => logFeeding(hasAmount ? toMl(parsedAmount, formUnit) : undefined, formUnit)}
              >
                {t("common.save")}
              </Button>
            </>
          )}
        </>
      ) : tab === "diaper" ? (
        <>
          {editing ? (
            <Segmented
              label={t("quick.diaper")}
              value={diaperType}
              onChange={setDiaperType}
              options={("wet dirty both dry".split(" ") as DiaperType[]).map((type) => ({ value: type, label: t(`diaper.${type}` as MessageKey) }))}
            />
          ) : (
            <div>
              <p className="mb-2 text-sm font-medium">{t("quick.tapToLog")}</p>
              <div className="grid grid-cols-2 gap-2">
                {(["wet", "dirty", "both", "dry"] as const).map((type) => (
                  <Button key={type} size="lg" onClick={() => logDiaper(type)}>
                    <DiaperIcon type={type} className="size-6 text-diaper" />
                    {t(`diaper.${type}` as MessageKey)}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <WhenPicker value={when} onChange={setWhen} />
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-xl border border-line bg-surface2 px-3.5 text-sm font-semibold text-fg transition active:scale-[0.98]"
            aria-expanded={showDiaperMore}
            onClick={() => setShowDiaperMore((v) => !v)}
          >
            {t("diaper.details")}
            {showDiaperMore ? <ChevronUp aria-hidden className="size-4 text-muted" /> : <ChevronDown aria-hidden className="size-4 text-muted" />}
          </button>
          {showDiaperMore && (
            <Expand className="flex flex-col gap-3">
              {(!editing || stool) && (
                <>
                  <p className="text-xs text-muted">{t("diaper.stoolHint")}</p>
                  <ChipGroup
                    label={t("diaper.color")}
                    value={color}
                    onChange={setColor}
                    options={COLORS.map((c) => ({ value: c, label: t(`diaper.color.${c}` as MessageKey) }))}
                  />
                  <ChipGroup
                    label={t("diaper.consistency")}
                    value={consistency}
                    onChange={setConsistency}
                    options={CONSISTENCIES.map((c) => ({ value: c, label: t(`diaper.consistency.${c}` as MessageKey) }))}
                  />
                </>
              )}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface2 p-3">
                <p className="text-sm font-semibold">{t("diaper.rash")}</p>
                <Switch checked={rash} onChange={setRash} label={t("diaper.rash")} />
              </div>
            </Expand>
          )}
          <Field label={t("common.note")}>
            {(id) => <input id={id} className={inputClass} value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          {editing && (
            <Button variant="primary" size="lg" onClick={saveDiaper}>
              {t("common.save")}
            </Button>
          )}
        </>
      ) : tab === "bath" ? (
        <>
          <ChipGroup
            label={t("bath.type")}
            value={bathType}
            onChange={(v) => v && setBathType(v)}
            options={BATH_TYPES.map((v) => ({ value: v, label: t(`bath.type.${v}`) }))}
          />
          {ageDays < CORD_DAYS && <p className="-mt-2 text-xs text-muted">{t("bath.cordHint")}</p>}
          <WhenPicker value={when} onChange={setWhen} />
          <ChipGroup
            label={t("bath.duration")}
            value={bathMinutes}
            onChange={setBathMinutes}
            options={BATH_DURATIONS.map((n) => ({ value: String(n), label: t("bath.minutes", { n }) }))}
          />
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface2 p-3">
            <p className="text-sm font-semibold">{t("bath.hair")}</p>
            <Switch checked={hairWashed} onChange={setHairWashed} label={t("bath.hair")} />
          </div>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-xl border border-line bg-surface2 px-3.5 text-sm font-semibold text-fg transition active:scale-[0.98]"
            aria-expanded={showBathMore}
            onClick={() => setShowBathMore((v) => !v)}
          >
            {t("bath.more")}
            {showBathMore ? <ChevronUp aria-hidden className="size-4 text-muted" /> : <ChevronDown aria-hidden className="size-4 text-muted" />}
          </button>
          {showBathMore && (
            <Expand className="flex flex-col gap-3">
              <MultiChipGroup
                label={t("bath.products")}
                values={products}
                onChange={setProducts}
                options={BATH_PRODUCTS.map((v) => ({ value: v, label: t(`bath.product.${v}`) }))}
              />
              <MultiChipGroup
                label={t("bath.skin")}
                hint={t("bath.skinHint")}
                values={skin}
                onChange={setSkin}
                options={BATH_SKIN.map((v) => ({ value: v, label: t(`bath.skin.${v}`) }))}
              />
              <ChipGroup label={t("bath.mood")} value={mood} onChange={setMood} options={BATH_MOODS.map((v) => ({ value: v, label: t(`bath.mood.${v}`) }))} />
            </Expand>
          )}
          <Field label={t("common.note")}>
            {(id) => <input id={id} className={inputClass} value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          <Button variant="primary" size="lg" onClick={saveBath}>
            {editing ? t("common.save") : t("bath.log")}
          </Button>
        </>
      ) : (
        <>
          <Field label={t("timer.sleepStart")}>
            {(id) => (
              <input
                id={id}
                type="datetime-local"
                className={inputClass}
                value={sleepStart}
                max={latest}
                onChange={(e) => setSleepStart(e.target.value)}
              />
            )}
          </Field>
          <Field label={t("timer.sleepEnd")}>
            {(id) => (
              <input
                id={id}
                type="datetime-local"
                className={inputClass}
                value={sleepEnd}
                max={latest}
                onChange={(e) => setSleepEnd(e.target.value)}
              />
            )}
          </Field>
          <Field label={t("common.note")}>
            {(id) => <input id={id} className={inputClass} value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          {sleepError && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {sleepError}
            </p>
          )}
          <Button variant="primary" size="lg" onClick={saveSleep}>
            {editing ? t("common.save") : t("timer.logSleep")}
          </Button>
        </>
      )}
      {formError && tab !== "sleep" && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {formError}
        </p>
      )}
    </>
  );
}

/** Chips where any number can be on. */
function MultiChipGroup<T extends string>({
  label,
  hint,
  values,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  values: T[];
  options: { value: T; label: string }[];
  onChange: (v: T[]) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      {hint && <p className="-mt-1 text-xs text-muted">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active = values.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active ? values.filter((v) => v !== o.value) : options.map((x) => x.value).filter((v) => v === o.value || values.includes(v)))}
              className={clsx(
                "min-h-11 rounded-full border px-4 text-sm font-medium",
                active ? "border-primary bg-primary text-primary-fg" : "border-line bg-surface2",
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function QuickLogSheet({ open, onClose, initialTab, editFeedingId, editSleepId, editDiaperId, editBathId, solid }: Props) {
  const t = useT();
  const title = editFeedingId
    ? t("quick.editFeeding")
    : editSleepId
      ? t("timer.editSleep")
      : editDiaperId
        ? t("quick.editDiaper")
        : editBathId
          ? t("bath.edit")
          : t("quick.title");
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <QuickLogLoader
        onClose={onClose}
        initialTab={initialTab}
        editFeedingId={editFeedingId}
        editSleepId={editSleepId}
        editDiaperId={editDiaperId}
        editBathId={editBathId}
        solid={solid}
      />
    </Sheet>
  );
}

/** For edits, waits for the entry to load so the form can start with the right values. */
function QuickLogLoader({ onClose, initialTab, editFeedingId, editSleepId, editDiaperId, editBathId, solid }: Omit<Props, "open">) {
  const { baby } = useApp();
  const feeding = useLiveQuery(async () => (editFeedingId ? ((await db.feedings.get(editFeedingId)) ?? null) : null), [editFeedingId]);
  const sleep = useLiveQuery(async () => (editSleepId ? ((await db.sleeps.get(editSleepId)) ?? null) : null), [editSleepId]);
  const diaper = useLiveQuery(async () => (editDiaperId ? ((await db.diapers.get(editDiaperId)) ?? null) : null), [editDiaperId]);
  const bath = useLiveQuery(async () => (editBathId ? ((await db.baths.get(editBathId)) ?? null) : null), [editBathId]);
  const lastBath = useLastBath(baby.id);
  if (editFeedingId && !feeding) return null;
  if (editSleepId && !sleep) return null;
  if (editDiaperId && !diaper) return null;
  if (editBathId && !bath) return null;
  if (lastBath === undefined) return null;
  return (
    <QuickLogForm
      onClose={onClose}
      initialTab={initialTab}
      editing={feeding ?? undefined}
      editingSleep={sleep ?? undefined}
      editingDiaper={diaper ?? undefined}
      editingBath={bath ?? undefined}
      lastBathType={lastBath?.type}
      solid={solid}
    />
  );
}

