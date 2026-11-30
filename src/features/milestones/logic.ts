import type { Milestone } from "@/db/types";
import { MILESTONES, MILESTONE_STAGES, type MilestoneCategory, type MilestoneStage, type MilestoneTemplate } from "./data";

/** Maps a baby's age in months to the most relevant CDC checklist stage. */
export function recommendedStage(ageMonths: number): MilestoneStage {
  for (const stage of MILESTONE_STAGES) {
    if (ageMonths <= stage + 0.5) return stage;
  }
  return MILESTONE_STAGES[MILESTONE_STAGES.length - 1];
}

export function milestonesForStage(stage: MilestoneStage): MilestoneTemplate[] {
  return MILESTONES.filter((m) => m.months === stage);
}

export function indexMilestones(rows: Milestone[]): Map<string, Milestone> {
  return new Map(rows.filter((r) => !r.deletedAt).map((r) => [r.code, r]));
}

export function stageProgress(stage: MilestoneStage, byCode: Map<string, Milestone>): { achieved: number; total: number } {
  const list = milestonesForStage(stage);
  const achieved = list.filter((t) => Boolean(byCode.get(t.code)?.achievedOn)).length;
  return { achieved, total: list.length };
}

export function groupByCategory(list: MilestoneTemplate[]): Map<MilestoneCategory, MilestoneTemplate[]> {
  const map = new Map<MilestoneCategory, MilestoneTemplate[]>();
  for (const item of list) {
    map.set(item.category, [...(map.get(item.category) ?? []), item]);
  }
  return map;
}
