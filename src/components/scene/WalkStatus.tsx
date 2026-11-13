"use client";

import { DISTRICTS } from "@/config/districts";
import { useEffect } from "react";

import { Button } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { INTERACTION_TEXT, districtArrivalText } from "@/config/interaction";
import { HOUSES } from "@/config/routes";
import { MAIN_CONTENT_ID } from "@/config/site";
import { TRANSITION_TEXT } from "@/config/transition";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

/** What a screen reader hears about the character, or "" when there is nothing to say. */
export function walkStatusText(
  phase: string,
  targetLabel: string | undefined,
  queued = false,
): string {
  // The exit itself is announced by the transition announcer; only the request waiting for it is ours.
  if (phase === "exiting") return queued ? INTERACTION_TEXT.statusQueued : "";
  if (phase === "moving") {
    return targetLabel === undefined
      ? INTERACTION_TEXT.statusWalking
      : `${targetLabel}: ${INTERACTION_TEXT.statusWalkingTo}. ${INTERACTION_TEXT.statusWalking}`;
  }
  if (phase === "approachingDoor") return INTERACTION_TEXT.statusAtDoor;
  return "";
}

function cancel(): void {
  useNavigationStore.getState().dispatch({ type: "CANCEL" });
}

/** The button goes away when pressed: keep the keyboard on the page instead of dropping it on <body>. */
function cancelAndRefocus(): void {
  cancel();
  document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
}

/**
 * Tells screen-reader users what the character is doing (a walk started from the keyboard would
 * otherwise be silent, WCAG 4.1.3: a polite live region, not role=status, which the loading overlay
 * owns) and gives everyone a way to stop a walk to a house before the door sequence starts: a
 * "Vazgeç" button and the Escape key (docs/adr/0010). Once the sequence runs it plays to the end;
 * a walk asked for during the exit is announced as saved, and Escape drops it.
 */
export function WalkStatus() {
  const ready = useSceneStore((state) => state.status === "ready");
  const phase = useNavigationStore((state) => state.phase);
  const targetHouseId = useNavigationStore((state) => state.targetHouseId);
  const targetDistrictId = useNavigationStore((state) => state.targetDistrictId);
  const arrivedDistrictId = useNavigationStore((state) => state.arrivedDistrictId);
  const queued = useNavigationStore((state) => state.queued !== null);
  const walking = ready && (phase === "moving" || phase === "approachingDoor");
  // Escape also drops a request that waits for the exit to end (it has no button: the next click replaces it).
  const waiting = ready && phase === "exiting" && queued;
  const cancellable = walking || waiting;
  // Houses and districts (the longest walks) can be given up with a button too.
  const button = walking && (targetHouseId !== null || targetDistrictId !== null);

  useEffect(() => {
    if (!cancellable) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // A dialog (the settings panel) already used this Escape to close itself: it does not also stop the walk.
      if (event.defaultPrevented) return;
      // Focus on the button goes away with it: keep it on the page.
      const onButton = document.activeElement?.closest("[data-walk-cancel]") != null;
      if (onButton) cancelAndRefocus();
      else cancel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [cancellable]);

  // A house, or a district (docs/adr/0019): its name is announced with the walk.
  const label =
    HOUSES.find((house) => house.id === targetHouseId)?.label ??
    (targetDistrictId === null ? undefined : DISTRICTS[targetDistrictId].label);
  const announced = cancellable;
  // After a walk into a district (or a placement there) the arrival is said once.
  const arrival =
    ready && !cancellable && arrivedDistrictId !== null
      ? districtArrivalText(DISTRICTS[arrivedDistrictId].label)
      : "";
  return (
    <>
      <div aria-live="polite" aria-atomic="true" data-testid="walk-status" className="sr-only">
        {announced ? walkStatusText(phase, label, queued) : arrival}
      </div>
      {button ? (
        // Always under the gear of the square (a 44 px button at the top right; docs/adr/0012): below
        // the brand panel on a phone (it would cover the heading beside it at 320 px), right under the
        // gear from `sm` up, where the brand panel stands clear on the left. Both add the safe-area
        // inset. The glass behind it keeps the amber text readable over any sky.
        <div
          data-walk-cancel
          className="pointer-events-none fixed top-[max(7rem,calc(var(--safe-top)+6rem))] right-[max(1rem,var(--safe-right))] z-(--z-raised) sm:top-[max(5.25rem,calc(var(--safe-top)+3.75rem))] sm:right-[max(1.5rem,var(--safe-right))]"
        >
          <GlassPanel padding="none" className="pointer-events-auto p-1">
            <Button variant="secondary" size="md" onClick={cancelAndRefocus}>
              {TRANSITION_TEXT.cancel}
              <span
                aria-hidden
                className="text-xs font-normal text-foreground-muted pointer-coarse:hidden"
              >
                {TRANSITION_TEXT.cancelHint}
              </span>
            </Button>
          </GlassPanel>
        </div>
      ) : null}
    </>
  );
}
