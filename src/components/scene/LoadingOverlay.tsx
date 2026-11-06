"use client";

import { useReducedMotion } from "motion/react";
import { useEffect } from "react";

import { PROGRESS_MAX_PERCENT, SCENE_TEXT } from "@/config/scene";
import { cx } from "@/lib/cx";
import { loadingStageLabel } from "@/lib/loadingDisplay";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { LoadingCompass } from "./LoadingCompass";
import { holdPageInert } from "./pageInert";
import { useDisplayedProgress } from "./useDisplayedProgress";

const INERT_HOLDER = "loading";

/**
 * Shown on "/" while the 3D chunk and its assets load: the brand compass whose needle swings to
 * north as loading completes, the name of the running stage and a percentage that eases up (it
 * never jumps). Under reduced motion the needle rests and the number is the real one. When loading
 * ends it fades out instead of being cut away (and, after an exit from an interior page, the warm
 * light behind it lifts at the same time, so the screen never jumps from dark to bright). Hidden,
 * it is invisible and out of the accessibility tree.
 *
 * The announcement region holds the title and the stage name, so a screen reader hears a few
 * changes, not every percent step; the percentage is visual only.
 *
 * While it shows, the page behind it is inert: the overlay is opaque and takes the pointer, and
 * the keyboard must not reach the skip link or the house links under it (Enter would start a walk
 * the visitor cannot see).
 */
export function LoadingOverlay({ visible }: { visible: boolean }) {
  const progress = useSceneStore((state) => state.progress);
  const reduceMotion = useReducedMotion() ?? false;
  const displayed = useDisplayedProgress(progress, reduceMotion);
  // After an exit from an interior page the warm light of the door transition is on screen: the
  // loading screen then lets it show through (dark compass on the light), instead of swinging the
  // whole screen to navy and back.
  const overLight = useNavigationStore((state) => state.phase === "exiting");
  const shownPercent = Math.round(displayed);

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
        "fixed inset-0 z-(--z-modal) flex flex-col items-center justify-center gap-5 transition-[opacity,visibility] duration-(--duration-slow) ease-out-soft",
        overLight ? "bg-transparent text-background" : "bg-background text-secondary",
        // While it shows it also takes the clicks: nothing on the page behind it may be pressed.
        visible
          ? "pointer-events-auto visible opacity-100"
          : "pointer-events-none invisible opacity-0",
      )}
    >
      <LoadingCompass percent={displayed} still={reduceMotion} />
      <div className={cx("text-center", overLight ? "text-background" : "text-foreground")}>
        <p className="text-base font-medium">{SCENE_TEXT.loading}</p>
        <p className="mt-1 text-sm opacity-80">{loadingStageLabel(progress)}</p>
      </div>
      {/* The percentage and the bar are visual only: announcing every step would flood a screen reader. */}
      <div aria-hidden className="flex w-56 flex-col items-center gap-2">
        <div className="h-1 w-full overflow-hidden rounded-full bg-current/20">
          <div
            className="h-full origin-left rounded-full bg-current"
            style={{ transform: `scaleX(${displayed / PROGRESS_MAX_PERCENT})` }}
          />
        </div>
        <span
          className={cx(
            "text-sm tabular-nums",
            overLight ? "text-background" : "text-foreground-muted",
          )}
        >
          {progress > 0 ? `%${shownPercent}` : "…"}
        </span>
      </div>
    </div>
  );
}
