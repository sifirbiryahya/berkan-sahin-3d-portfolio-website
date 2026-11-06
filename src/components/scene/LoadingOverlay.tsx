"use client";

import { useEffect } from "react";

import { CompassLogo } from "@/components/brand/CompassLogo";
import { cx } from "@/lib/cx";
import { SCENE_TEXT } from "@/config/scene";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { holdPageInert } from "./pageInert";

const INERT_HOLDER = "loading";

/**
 * Shown on "/" while the 3D chunk and its assets load: a slowly turning compass and the progress.
 * The turning stops for visitors who prefer reduced motion. When loading ends it fades out instead
 * of being cut away (and, after an exit from an interior page, the warm light behind it lifts at
 * the same time, so the screen never jumps from dark to bright). Hidden, it is invisible and out
 * of the accessibility tree, and it is not an announcement region any more.
 *
 * While it shows, the page behind it is inert: the overlay is opaque and takes the pointer, and
 * the keyboard must not reach the skip link or the house links under it (Enter would start a walk
 * the visitor cannot see).
 */
export function LoadingOverlay({ visible }: { visible: boolean }) {
  const progress = useSceneStore((state) => state.progress);
  // After an exit from an interior page the warm light of the door transition is on screen: the
  // loading screen then lets it show through (dark compass on the light), instead of swinging the
  // whole screen to navy and back.
  const overLight = useNavigationStore((state) => state.phase === "exiting");

  useEffect(() => {
    holdPageInert(INERT_HOLDER, visible);
    return () => holdPageInert(INERT_HOLDER, false);
  }, [visible]);

  return (
    <div
      role={visible ? "status" : undefined}
      aria-live={visible ? "polite" : undefined}
      aria-hidden={visible ? undefined : true}
      className={cx(
        "fixed inset-0 z-(--z-modal) flex flex-col items-center justify-center gap-4 transition-[opacity,visibility] duration-(--duration-slow) ease-out-soft",
        overLight ? "bg-transparent text-background" : "bg-background text-secondary",
        // While it shows it also takes the clicks: nothing on the page behind it may be pressed.
        visible
          ? "pointer-events-auto visible opacity-100"
          : "pointer-events-none invisible opacity-0",
      )}
    >
      <CompassLogo className="size-20 animate-[spin_8s_linear_infinite] motion-reduce:animate-none" />
      <p className={cx("text-sm", overLight ? "text-background" : "text-foreground")}>
        {SCENE_TEXT.loading}
        {/* The percentage is visual only: announcing every step would flood a screen reader. */}
        <span aria-hidden>{progress > 0 ? ` %${progress}` : "…"}</span>
      </p>
    </div>
  );
}
