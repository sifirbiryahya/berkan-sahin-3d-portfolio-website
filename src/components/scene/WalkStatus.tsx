"use client";

import { useEffect } from "react";

import { INTERACTION_TEXT } from "@/config/interaction";
import { HOUSES } from "@/config/routes";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

/** What a screen reader hears about a walk, or "" when there is nothing to say. */
export function walkStatusText(phase: string, targetLabel: string | undefined): string {
  if (phase === "moving") {
    return targetLabel === undefined
      ? INTERACTION_TEXT.statusWalking
      : `${targetLabel}: ${INTERACTION_TEXT.statusWalkingTo}. ${INTERACTION_TEXT.statusWalking}`;
  }
  if (phase === "approachingDoor") return INTERACTION_TEXT.statusAtDoor;
  return "";
}

/**
 * Tells screen-reader users (a polite live region, not role=status: the loading overlay owns that role) what the character is doing (a walk started from the keyboard would
 * otherwise be silent, WCAG 4.1.3) and gives the keyboard a way to stop it: Escape. The entering
 * dialog has its own Escape handling, so this one is only active while walking or at the door.
 */
export function WalkStatus() {
  const ready = useSceneStore((state) => state.status === "ready");
  const phase = useNavigationStore((state) => state.phase);
  const targetHouseId = useNavigationStore((state) => state.targetHouseId);
  const walking = ready && (phase === "moving" || phase === "approachingDoor");

  useEffect(() => {
    if (!walking) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") useNavigationStore.getState().dispatch({ type: "CANCEL" });
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [walking]);

  const label = HOUSES.find((house) => house.id === targetHouseId)?.label;
  return (
    <div aria-live="polite" aria-atomic="true" data-testid="walk-status" className="sr-only">
      {walking ? walkStatusText(phase, label) : ""}
    </div>
  );
}
