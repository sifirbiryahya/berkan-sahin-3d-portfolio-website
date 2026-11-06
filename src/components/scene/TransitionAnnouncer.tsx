"use client";

import { useNavigationStore } from "@/store/navigation";
import { HOUSES } from "@/config/routes";

import { transitionAnnouncement } from "./transitionAnnouncement";

/**
 * A polite live region for the door transition, in the root layout so that it exists before its
 * text changes and survives both page changes (docs/adr/0010). Not `role="status"`: the loading
 * screen is the one status of the page. Invisible, never takes focus.
 */
export function TransitionAnnouncer() {
  const phase = useNavigationStore((state) => state.phase);
  const stage = useNavigationStore((state) => state.sequence?.stage ?? null);
  const kind = useNavigationStore((state) => state.sequence?.kind ?? null);
  const targetHouseId = useNavigationStore((state) => state.targetHouseId);

  const text =
    kind === null || stage === null
      ? ""
      : transitionAnnouncement(
          phase,
          { kind, stage },
          HOUSES.find((house) => house.id === targetHouseId)?.label,
        );

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      data-testid="transition-announcer"
      className="sr-only"
    >
      {text}
    </div>
  );
}
