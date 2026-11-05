"use client";

import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { INTERACTION_TEXT } from "@/config/interaction";
import { HOUSES } from "@/config/routes";
import { MAIN_CONTENT_ID } from "@/config/site";
import { useNavigationStore } from "@/store/navigation";

const TITLE_ID = "entering-title";

function cancel(): void {
  useNavigationStore.getState().dispatch({ type: "CANCEL" });
}

/**
 * Temporary stage 6 stand-in for the door transition (stage 7 replaces it): once the character stands
 * at an open door, show which route lies behind it. The visitor can go there (a real link) or step
 * back. It is a modal dialog: focus moves into it, Tab stays inside, Escape steps back and focus
 * returns to where it came from.
 */
export function EnteringOverlay() {
  const phase = useNavigationStore((state) => state.phase);
  const targetHouseId = useNavigationStore((state) => state.targetHouseId);
  const house = HOUSES.find((candidate) => candidate.id === targetHouseId);
  const open = phase === "entering" && house !== undefined;

  const goRef = useRef<HTMLAnchorElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    // After a click on the canvas focus is on <body>: give it back to the page content instead.
    const active = document.activeElement;
    const before =
      active instanceof HTMLElement && active !== document.body
        ? active
        : document.getElementById(MAIN_CONTENT_ID);
    goRef.current?.focus();

    // A modal dialog keeps the keyboard to itself: Escape steps back, Tab stays between its two
    // controls (listened on the document, because focus may start anywhere).
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        cancel();
        return;
      }
      if (event.key !== "Tab") return;
      const first = goRef.current;
      const last = cancelRef.current;
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (
        !first.contains(document.activeElement) &&
        !last.contains(document.activeElement)
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      before?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={TITLE_ID}
      className="pointer-events-auto fixed inset-0 z-(--z-overlay) flex items-start justify-center bg-background/40 p-4 pt-20 sm:pt-24"
    >
      <GlassPanel padding="lg" className="flex w-full max-w-sm flex-col gap-4 text-center">
        <h2 id={TITLE_ID} className="font-serif text-2xl font-semibold text-secondary">
          {INTERACTION_TEXT.enteringTitle}: {house.label}
        </h2>
        <p className="text-sm text-foreground">
          {INTERACTION_TEXT.enteringRoute}: <code data-testid="entering-route">{house.href}</code>
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <ButtonLink ref={goRef} href={house.href} prefetch={false}>
            {INTERACTION_TEXT.enteringGo}
          </ButtonLink>
          <Button ref={cancelRef} variant="secondary" onClick={cancel}>
            {INTERACTION_TEXT.enteringCancel}
          </Button>
        </div>
      </GlassPanel>
    </div>
  );
}
