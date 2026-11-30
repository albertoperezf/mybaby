import { describe, expect, it } from "vitest";
import { awakeWindowMin, normalizeTrackers, toggleTracker } from "@/features/home/trackers";

describe("home trackers", () => {
  it("normalizes to valid, unique trackers in display order, never empty", () => {
    expect(normalizeTrackers(["nap", "feed"])).toEqual(["feed", "nap"]);
    expect(normalizeTrackers(["diaper", "diaper", "bogus"])).toEqual(["diaper"]);
    expect(normalizeTrackers([])).toEqual(["feed"]);
    expect(normalizeTrackers(undefined)).toEqual(["feed"]);
    expect(normalizeTrackers("nap")).toEqual(["feed"]);
  });

  it("adds and removes trackers but keeps at least one", () => {
    expect(toggleTracker(["feed"], "nap", true)).toEqual(["feed", "nap"]);
    expect(toggleTracker(["feed", "diaper", "nap"], "diaper", false)).toEqual(["feed", "nap"]);
    expect(toggleTracker(["diaper"], "diaper", false)).toEqual(["diaper"]);
    expect(toggleTracker(["feed", "nap"], "nap", true)).toEqual(["feed", "nap"]);
  });

  it("uses a longer awake window as the baby grows", () => {
    const windows = [0, 27, 28, 89, 90, 179, 180, 269, 270, 400].map(awakeWindowMin);
    expect(windows).toEqual([60, 60, 90, 90, 120, 120, 150, 150, 180, 180]);
  });
});
