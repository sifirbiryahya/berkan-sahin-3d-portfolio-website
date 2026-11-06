import { TRANSITION_TEXT } from "@/config/transition";
import type { NavigationPhase, Sequence } from "@/store/navigation";

/**
 * What a screen reader hears about the door transition, or "" when there is nothing to say. It is
 * driven by the machine, not by a page: the region lives in the root layout, so it exists before
 * the text changes and survives both page changes (a live region that mounts already filled is
 * usually not read out).
 */
export function transitionAnnouncement(
  phase: NavigationPhase,
  sequence: Pick<Sequence, "kind" | "stage"> | null,
  houseLabel?: string,
): string {
  if (sequence === null) return "";
  if (sequence.kind === "enter") {
    if (phase === "entering") return transitionText.entering(houseLabel);
    return sequence.stage === "reveal" ? TRANSITION_TEXT.arrived : "";
  }
  if (phase !== "exiting") return "";
  // While the scene loads the loading screen speaks for itself: the same words are not repeated.
  if (sequence.stage === "waiting") return "";
  return sequence.stage === "reveal" ? TRANSITION_TEXT.backOnSquare : TRANSITION_TEXT.exiting;
}

const transitionText = {
  entering: (houseLabel?: string) =>
    houseLabel === undefined
      ? TRANSITION_TEXT.entering
      : `${houseLabel}: ${TRANSITION_TEXT.entering}`,
};
