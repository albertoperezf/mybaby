import type { Feeding } from "@/db/types";

/** Start on the side that wasn't used last. Unknown when the last session used both sides. */
export function suggestedBreastSide(last: Feeding["side"] | null | undefined): "left" | "right" | null {
  return last === "left" ? "right" : last === "right" ? "left" : null;
}
