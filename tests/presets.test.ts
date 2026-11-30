import { describe, expect, it } from "vitest";
import { buildFeedingPresets } from "@/features/feeding/presets";
import { ozToMl } from "@/lib/units";

describe("smart feeding presets", () => {
  it("falls back to default presets when there is no feeding history", () => {
    const home = buildFeedingPresets([], "oz", 3, 3);
    expect(home.map((p) => p.label)).toEqual(["2 oz", "3 oz", "4 oz"]);
    expect(home.every((p) => !p.isLast && !p.isRecent)).toBe(true);

    const quick = buildFeedingPresets([], "ml", 4, 3);
    expect(quick.map((p) => p.label)).toEqual(["60 ml", "90 ml", "120 ml", "150 ml"]);
  });

  it("leads with up to 3 distinct recent amounts (newest first) and fills remaining slots", () => {
    const recent = [ozToMl(7), ozToMl(7), ozToMl(5), ozToMl(6), ozToMl(3)];

    const home = buildFeedingPresets(recent, "oz", 3, 3);
    expect(home.map((p) => p.label)).toEqual(["7 oz", "5 oz", "6 oz"]);
    expect(home[0].isLast).toBe(true);
    expect(home[1].isLast).toBe(false);
    expect(home.every((p) => p.isRecent)).toBe(true);

    const quick = buildFeedingPresets(recent, "oz", 4, 3);
    expect(quick.map((p) => p.label)).toEqual(["7 oz", "5 oz", "6 oz", "2 oz"]);
    expect(quick[3].isRecent).toBe(false);
  });

  it("deduplicates recent amounts against default presets in ml", () => {
    const recent = [120, 150];
    const home = buildFeedingPresets(recent, "ml", 3, 3);
    expect(home.map((p) => p.label)).toEqual(["120 ml", "150 ml", "60 ml"]);
    expect(home[0].isLast).toBe(true);
  });
});
