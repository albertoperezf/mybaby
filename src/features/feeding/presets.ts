import { formatVolume, toMl, volumeNumber } from "@/lib/units";

const DEFAULT_PRESETS = {
  oz: [2, 3, 4, 5],
  ml: [60, 90, 120, 150],
} as const;

export interface FeedingPreset {
  ml: number;
  value: number;
  label: string;
  isLast: boolean;
  isRecent: boolean;
}

/**
 * Builds up to `count` bottle presets: leads with up to `maxRecent` distinct recent amounts
 * (most recent first), then fills remaining slots from the default sizes without duplicates.
 */
export function buildFeedingPresets(
  recentAmountsMl: readonly number[],
  unit: "oz" | "ml",
  count: number,
  maxRecent = 3,
): FeedingPreset[] {
  const out: FeedingPreset[] = [];
  const seen = new Set<number>();

  for (const ml of recentAmountsMl) {
    if (out.length >= Math.min(count, maxRecent)) break;
    if (!Number.isFinite(ml) || ml <= 0) continue;
    const val = volumeNumber(ml, unit);
    if (seen.has(val)) continue;
    seen.add(val);
    out.push({
      ml,
      value: val,
      label: formatVolume(ml, unit),
      isLast: out.length === 0,
      isRecent: true,
    });
  }

  for (const defVal of DEFAULT_PRESETS[unit]) {
    if (out.length >= count) break;
    if (seen.has(defVal)) continue;
    seen.add(defVal);
    const ml = toMl(defVal, unit);
    out.push({
      ml,
      value: defVal,
      label: formatVolume(ml, unit),
      isLast: false,
      isRecent: false,
    });
  }

  return out;
}
