"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { TRANSITION } from "@/config/transition";
import { MAIN_CONTENT_ID } from "@/config/site";
import { sceneLife, useSceneStore, type SceneLife } from "@/store/scene";

import { TransitionAnnouncer } from "./TransitionAnnouncer";
import { currentSceneLife } from "./currentSceneLife";
import { holdPageInert } from "./pageInert";
import {
  createTransitionRunner,
  type RunnerDeps,
  type TransitionRunner,
  type VeilPaint,
} from "./transitionRunner";

const { veil: VEIL } = TRANSITION;
const INERT_HOLDER = "transition";
const VEIL_BACKGROUND = `radial-gradient(ellipse at ${VEIL.focusXPercent}% ${VEIL.focusYPercent}%, ${VEIL.centerColor} 0%, ${VEIL.midColor} ${VEIL.midStopPercent}%, ${VEIL.edgeColor} 100%)`;

/**
 * The warm light that covers the screen during the door transition, and the one component that
 * runs it (docs/adr/0010). It sits in the root layout, so it survives the route change it pushes.
 * The timing and the push live in `transitionRunner.ts`; this file only wires that to the browser
 * and the DOM. The light is written straight into `style` (60 times a second, no React render).
 */
export function TransitionDirector() {
  const router = useRouter();
  const routerRef = useRef(router);
  const veilRef = useRef<HTMLDivElement>(null);
  const spinnerRef = useRef<HTMLDivElement>(null);
  // One runner for the life of the component: its record of what it already pushed must survive a
  // stop and a start (React StrictMode, Fast Refresh).
  const runnerRef = useRef<TransitionRunner | null>(null);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  useEffect(() => {
    const veil = veilRef.current;
    const spinner = spinnerRef.current;
    if (veil === null || spinner === null) return undefined;

    const paint = ({ opacity, active, blocking, spinner: showSpinner }: VeilPaint) => {
      veil.style.opacity = String(opacity);
      veil.style.visibility = active || opacity > 0 ? "visible" : "hidden";
      // While the light covers the screen it takes the clicks, so nothing behind it can be pressed.
      // It lets go as soon as it has lifted, even if the exit is still closing the door.
      veil.style.pointerEvents = blocking ? "auto" : "none";
      veil.dataset.active = String(active);
      veil.dataset.blocking = String(blocking);
      // The loading screen has its own progress mark: two would be one too many.
      spinner.hidden = !showSpinner || useSceneStore.getState().status === "loading";
    };

    const deps: RunnerDeps = {
      push: (href) => routerRef.current.push(href),
      now: () => performance.now(),
      paint,
      setTimeout: (callback, delayMs) => window.setTimeout(callback, delayMs),
      clearTimeout: (handle) => window.clearTimeout(handle),
      requestFrame: (callback) => window.requestAnimationFrame(callback),
      cancelFrame: (handle) => window.cancelAnimationFrame(handle),
      isVisible: () => document.visibilityState === "visible",
      pathname: () => window.location.pathname,
      sceneLife: currentSceneLife,
      setInert: (inert) => holdPageInert(INERT_HOLDER, inert),
      focusMain: () => {
        document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
      },
      onWake: (callback) => {
        const onVisibility = () => {
          if (document.visibilityState === "visible") callback("visible", false);
        };
        const onPageShow = (event: PageTransitionEvent) => callback("pageshow", event.persisted);
        const onFocus = () => callback("focus", false);
        const onPopState = () => callback("popstate", false);
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("pageshow", onPageShow);
        window.addEventListener("focus", onFocus);
        window.addEventListener("popstate", onPopState);
        return () => {
          document.removeEventListener("visibilitychange", onVisibility);
          window.removeEventListener("pageshow", onPageShow);
          window.removeEventListener("focus", onFocus);
          window.removeEventListener("popstate", onPopState);
        };
      },
      onSceneLife: (callback) => {
        let last: SceneLife = sceneLife(useSceneStore.getState());
        return useSceneStore.subscribe((state) => {
          const life = sceneLife(state);
          if (life === last) return;
          last = life;
          callback(life);
        });
      },
    };

    runnerRef.current ??= createTransitionRunner(deps);
    return runnerRef.current.start();
  }, []);

  return (
    <>
      <TransitionAnnouncer />
      <div
        ref={veilRef}
        data-testid="transition-veil"
        data-active="false"
        data-blocking="false"
        aria-hidden="true"
        className="pointer-events-none invisible fixed inset-0 z-(--z-overlay) flex items-center justify-center opacity-0"
        style={{ background: VEIL_BACKGROUND }}
      >
        <div
          ref={spinnerRef}
          hidden
          className="size-10 animate-spin rounded-full border-4 border-background/30 border-t-background motion-reduce:animate-none"
        />
      </div>
    </>
  );
}
