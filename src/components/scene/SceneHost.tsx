"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { DEFAULT_QUALITY, TOUCH_QUALITY } from "@/config/quality";
import { SCENE_LOAD_TIMEOUT_MS, SCENE_ROUTE } from "@/config/scene";
import { cx } from "@/lib/cx";
import { parseFxOff, parseQualityOverride } from "@/lib/sceneParams";
import { canCreateWebGL2 } from "@/lib/webgl";
import { useSceneStore } from "@/store/scene";

import { LoadingOverlay } from "./LoadingOverlay";
import { SceneErrorBoundary } from "./SceneErrorBoundary";
import { SceneFallback } from "./SceneFallback";
import { SceneLoader } from "./SceneLoader";

const TOUCH_QUERY = "(pointer: coarse)";

/**
 * Lives in the root layout and owns the persistent 3D scene (docs/adr/0002).
 *
 * - Nothing scene-related renders on the server or on the first client render (hydration safe).
 * - The 3D chunk is requested only after the visitor has been on "/" (and WebGL2 exists): opening
 *   /cv directly never downloads three.js.
 * - After that the scene stays mounted. Off "/" it is hidden (`visibility`, not `display:none`, so
 *   the canvas keeps its size) and its frameloop is "never".
 */
export function SceneHost() {
  const pathname = usePathname();
  const active = pathname === SCENE_ROUTE;
  const status = useSceneStore((state) => state.status);
  const hasEnteredSquare = useSceneStore((state) => state.hasEnteredSquare);

  useEffect(() => {
    if (!active || hasEnteredSquare || status === "unsupported") return;

    const store = useSceneStore.getState();
    // StrictMode runs this effect twice with the same closure: ask the store, not the closure.
    if (store.hasEnteredSquare) return;
    if (!canCreateWebGL2()) {
      store.setStatus("unsupported");
      return;
    }
    const coarse =
      typeof window.matchMedia === "function" && window.matchMedia(TOUCH_QUERY).matches;
    store.setTouch(coarse);
    // The URL overrides are read once, here (docs/adr/0011).
    const qualityOverride = parseQualityOverride(window.location.search);
    store.setOverrides({ quality: qualityOverride, fxOff: parseFxOff(window.location.search) });
    store.setQuality(qualityOverride ?? (coarse ? TOUCH_QUALITY : DEFAULT_QUALITY));
    store.enterSquare();
  }, [active, hasEnteredSquare, status]);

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

  const showScene = hasEnteredSquare && status !== "failed" && status !== "unsupported";
  const showFallback = active && (status === "failed" || status === "unsupported");

  return (
    <>
      {showScene ? (
        <div
          data-scene-status={status}
          data-scene-active={active}
          // Decorative: the pages and the 2D menu carry all the content.
          aria-hidden="true"
          inert={!active}
          className={cx("fixed inset-0 z-(--z-base)", !active && "pointer-events-none invisible")}
        >
          <SceneErrorBoundary onError={() => useSceneStore.getState().setStatus("failed")}>
            <SceneLoader active={active} />
          </SceneErrorBoundary>
        </div>
      ) : null}
      {showScene ? <LoadingOverlay visible={active && status === "loading"} /> : null}
      {showFallback ? <SceneFallback /> : null}
    </>
  );
}
