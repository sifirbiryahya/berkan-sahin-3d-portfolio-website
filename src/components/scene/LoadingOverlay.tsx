"use client";

import { useEffect, useSyncExternalStore } from "react";

import { PROGRESS_MAX_PERCENT, SCENE_TEXT } from "@/config/scene";
import { cx } from "@/lib/cx";
import { loadingStageLabel } from "@/lib/loadingDisplay";
import { useMotionPreference } from "@/lib/useMotionPreference";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { LoadingCompass } from "./LoadingCompass";
import { holdPageInert } from "./pageInert";
import { useDisplayedProgress } from "./useDisplayedProgress";

const INERT_HOLDER = "loading";

const subscribeNever = (): (() => void) => () => undefined;
/** False in the server HTML and while hydrating, true as soon as the scripts run. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

/**
 * Shown on "/" while the 3D chunk and its assets load: the brand compass whose needle swings to
 * north as loading completes, the name of the running stage and a percentage that eases up (it
 * never jumps). Under reduced motion the needle rests and the number is the real one. When loading
 * ends it first lets the dial finish (a fraction of a second), then fades out instead of being cut
 * away (and, after an exit from an interior page, the warm light behind it lifts at the same time,
 * so the screen never jumps from dark to bright).
 *
 * Screen readers: the visual overlay is hidden from them. A separate, always mounted polite status
 * region (visually hidden) is filled with the title and the stage name while loading and emptied
 * afterwards, so a reader that ignores regions that appear already filled still hears the changes;
 * it hears a few stage changes, never every percent step.
 *
 * While it shows, the page behind it is inert: the overlay is opaque and takes the pointer, and
 * the keyboard must not reach the skip link or the house links under it (Enter would start a walk
 * the visitor cannot see). The overlay is part of the server HTML on "/" (SceneHost), so the first
 * paint is already the loading screen; `inert` can only be set once JavaScript runs, so until then
 * a CSS rule (globals.css) keyed on `data-shown` hides the page content from the keyboard and from
 * assistive technology too. Without JavaScript the rule is switched off (<noscript> in the layout).
 */
export function LoadingOverlay({ visible }: { visible: boolean }) {
  const progress = useSceneStore((state) => state.progress);
  const reduceMotion = useMotionPreference();
  const displayed = useDisplayedProgress(progress, reduceMotion);
  // After an exit from an interior page the warm light of the door transition is on screen: the
  // loading screen then lets it show through (dark compass on the light), instead of swinging the
  // whole screen to navy and back.
  const overLight = useNavigationStore((state) => state.phase === "exiting");
  // The load is over but the dial has not reached the end yet: stay a moment longer.
  const finishing =
    !visible &&
    !reduceMotion &&
    progress >= PROGRESS_MAX_PERCENT &&
    displayed < PROGRESS_MAX_PERCENT;
  const shown = visible || finishing;
  const shownPercent = Math.round(displayed);
  const hydrated = useHydrated();

  useEffect(() => {
    holdPageInert(INERT_HOLDER, shown);
    return () => holdPageInert(INERT_HOLDER, false);
  }, [shown]);

  return (
    <>
      <p role="status" className="sr-only">
        {visible ? `${SCENE_TEXT.loading}. ${loadingStageLabel(progress)}` : ""}
      </p>
      <div
        aria-hidden
        data-testid="loading-overlay"
        data-loading-overlay
        data-shown={shown}
        // Cancels the CSS-only give-up timer of the server HTML (globals.css).
        data-js={hydrated ? "true" : undefined}
        className={cx(
          "fixed inset-0 z-(--z-modal) flex flex-col items-center justify-center gap-5 transition-[opacity,visibility] duration-(--duration-slow) ease-out-soft",
          overLight ? "bg-transparent text-background" : "bg-background text-secondary",
          // While it shows it also takes the clicks: nothing on the page behind it may be pressed.
          shown
            ? "pointer-events-auto visible opacity-100"
            : "pointer-events-none invisible opacity-0",
        )}
      >
        <LoadingCompass percent={displayed} still={reduceMotion} overLight={overLight} />
        <div className={cx("text-center", overLight ? "text-background" : "text-foreground")}>
          <p className="text-base font-medium">{SCENE_TEXT.loading}</p>
          <p className={cx("mt-1 text-sm", overLight ? "" : "opacity-80")}>
            {loadingStageLabel(progress)}
          </p>
        </div>
        <div className="flex w-64 flex-col items-center gap-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-current/20">
            <div
              className="h-full origin-left rounded-full bg-current"
              style={{ transform: `scaleX(${displayed / PROGRESS_MAX_PERCENT})` }}
            />
          </div>
          <span
            className={cx(
              "text-base font-medium tabular-nums",
              overLight ? "text-background" : "text-foreground",
            )}
          >
            {progress > 0 ? `%${shownPercent}` : "…"}
          </span>
        </div>
      </div>
    </>
  );
}
