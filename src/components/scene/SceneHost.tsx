"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { qualityPlan } from "@/config/quality";
import { SCENE_LOAD_TIMEOUT_MS, SCENE_ROUTE } from "@/config/scene";
import { cx } from "@/lib/cx";
import { parseFxOff, parseQualityOverride } from "@/lib/sceneParams";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";
import { currentSettings, useSettingsStore } from "@/store/settings";

import { LoadingOverlay } from "./LoadingOverlay";
import { SceneErrorBoundary } from "./SceneErrorBoundary";
import { SceneFallback } from "./SceneFallback";
import { SceneLoader } from "./SceneLoader";
import { preloadSceneTextures } from "./preloadTextures";
import { currentSimpleReason, isSimpleModeReason } from "./simpleDecision";

const TOUCH_QUERY = "(pointer: coarse)";

/**
 * Lives in the root layout and owns the persistent 3D scene (docs/adr/0002).
 *
 * - Nothing scene-related renders on the server or on the first client render (hydration safe),
 *   except the loading screen on "/": it is part of the server HTML, so it is there on the very
 *   first paint instead of ~1 s later, when the page used to turn inert (docs/adr/0012).
 * - The 3D chunk is requested only after the visitor has been on "/" (and WebGL2 exists, and simple
 *   mode is off): opening /cv directly never downloads three.js, and neither does simple mode.
 * - After that the scene stays mounted. Off "/" it is hidden (`visibility`, not
 *   `display:none`, so the canvas keeps its size) and its frameloop is "never".
 * - Simple mode (the "Basit mod" setting, or a weak device: docs/adr/0012) takes the same path as
 *   a browser without WebGL2: status "unsupported", no canvas. The 2D menu does everything. When
 *   it is switched on while the scene runs, the canvas is kept paused and hidden instead (store
 *   `retained`), and switching it off resumes the same canvas.
 */
export function SceneHost() {
  const pathname = usePathname();
  const active = pathname === SCENE_ROUTE;
  const status = useSceneStore((state) => state.status);
  const hasEnteredSquare = useSceneStore((state) => state.hasEnteredSquare);
  const simple = useSceneStore((state) => isSimpleModeReason(state.simpleReason));
  const retained = useSceneStore((state) => state.retained);
  const paused = useSceneStore((state) => state.paused);
  // Both are read only to run the decision again when the visitor changes the mode (or when the
  // saved settings arrive); the decision itself reads the settings through currentSimpleReason.
  const mode = useSettingsStore((state) => state.mode);
  const settingsHydrated = useSettingsStore((state) => state.hydrated);

  useEffect(() => {
    if (!active) return;

    const store = useSceneStore.getState();
    const simpleReason = currentSimpleReason();
    if (simpleReason !== null) {
      // From a running scene too: the visitor turned simple mode on, the canvas goes away.
      if (store.simpleReason !== simpleReason || store.status !== "unsupported") {
        // A walk in progress ends with the 3D view: nobody sees the character any more.
        const { phase, dispatch } = useNavigationStore.getState();
        if (phase === "moving" || phase === "approachingDoor") dispatch({ type: "CANCEL" });
        store.setSimple(simpleReason);
      }
      return;
    }
    // Simple mode was left for 3D: forget that the square was ruled out, then start as a new visit.
    if (store.simpleReason !== null) store.leaveSimple();

    // StrictMode runs this effect twice with the same closure: ask the store, not the closure.
    if (useSceneStore.getState().hasEnteredSquare) return;
    const coarse =
      typeof window.matchMedia === "function" && window.matchMedia(TOUCH_QUERY).matches;
    store.setTouch(coarse);
    // The URL overrides are read once, here (docs/adr/0011).
    const qualityOverride = parseQualityOverride(window.location.search);
    store.setOverrides({ quality: qualityOverride, fxOff: parseFxOff(window.location.search) });
    // URL override > the "Kalite" setting > the device default (docs/adr/0011, docs/adr/0012).
    store.setQuality(
      qualityPlan({ setting: currentSettings().quality, override: qualityOverride, touch: coarse })
        .start,
    );
    // The decision is 3D: the textures can start downloading next to the chunk.
    preloadSceneTextures();
    store.enterSquare();
  }, [active, hasEnteredSquare, status, mode, settingsHydrated]);

  // A chunk or texture that hangs (no error, no progress) must not trap the visitor behind the
  // loading overlay: after a while the 2D menu takes over.
  useEffect(() => {
    // Only while the visitor is on the square: a load that is waiting behind an interior page
    // (they left "/" meanwhile) has not hung, it is just not being looked at.
    if (status !== "loading" || !active) return undefined;
    const timer = setTimeout(
      () => useSceneStore.getState().setStatus("failed"),
      SCENE_LOAD_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [status, active]);

  // A scene that ran when simple mode was switched on stays mounted (paused and hidden, like on an
  // interior page): unmounting its canvas would leak a WebGL context every time (docs/adr/0012).
  const showScene =
    hasEnteredSquare && status !== "failed" && (status !== "unsupported" || retained);
  // What the visitor sees and can use: the square, with the 3D scene wanted.
  const sceneActive = active && !simple;
  const showFallback = active && (status === "failed" || status === "unsupported");
  // The server HTML and the first client render of "/" have not decided anything yet: the loading
  // screen is already up, so the first paint is the loading screen and not the page behind it.
  const awaitingDecision = active && status === "unloaded";
  // It also stays one render after the load gave up or simple mode took over, to fade out.
  const showOverlay = showScene || awaitingDecision || showFallback;

  return (
    <>
      {showScene ? (
        <div
          data-scene-status={status}
          data-scene-active={sceneActive}
          // Decorative: the pages and the 2D menu carry all the content.
          aria-hidden="true"
          // A dialog on top (settings) keeps the scene out of reach as well as out of the loop.
          inert={!sceneActive || paused}
          className={cx(
            // The canvas area only: no page scroll, pull-to-refresh, double-tap zoom, text selection,
            // tap flash or touch callout on a finger (the pinch is the camera zoom, docs/adr/0012).
            "fixed inset-0 z-(--z-base) touch-none overscroll-none select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]",
            !sceneActive && "pointer-events-none invisible",
          )}
        >
          <SceneErrorBoundary onError={() => useSceneStore.getState().setStatus("failed")}>
            <SceneLoader active={sceneActive} />
          </SceneErrorBoundary>
        </div>
      ) : null}
      {showOverlay ? (
        <LoadingOverlay visible={active && (status === "loading" || awaitingDecision)} />
      ) : null}
      {/* Simple mode explains itself inside its own menu (SimpleMenu). */}
      {showFallback && !simple ? <SceneFallback /> : null}
    </>
  );
}
