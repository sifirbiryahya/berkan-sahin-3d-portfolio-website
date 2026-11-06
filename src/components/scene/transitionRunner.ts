import type { Route } from "next";

import { HOUSES, ROUTES, type HouseId } from "@/config/routes";
import { TRANSITION } from "@/config/transition";
import { useNavigationStore, type NavigationState } from "@/store/navigation";
import type { SceneLife } from "@/store/scene";
import { nextDue, veilAt, type Due } from "@/store/sequence";

/** What the runner paints each frame: the warm light and whether it blocks the page behind it. */
export interface VeilPaint {
  opacity: number;
  /** A sequence is running (it ends with the exit's last step, which can be after the light lifted). */
  active: boolean;
  /**
   * The light takes pointer events, so a click cannot reach the page behind: from the start of the
   * sequence until the revealing light has lifted below `TRANSITION.veil.releaseOpacity`.
   */
  blocking: boolean;
  /** The pushed page is slow to arrive: show a small progress mark. */
  spinner: boolean;
}

/** Everything the runner needs from the browser, so it can be driven by a test clock. */
export interface RunnerDeps {
  push: (href: Route) => void;
  now: () => number;
  paint: (paint: VeilPaint) => void;
  setTimeout: (callback: () => void, delayMs: number) => number;
  clearTimeout: (handle: number) => void;
  requestFrame: (callback: () => void) => number;
  cancelFrame: (handle: number) => void;
  isVisible: () => boolean;
  pathname: () => string;
  sceneLife: () => SceneLife;
  /** Moves keyboard focus to the main region of the page that just arrived. */
  focusMain: () => void;
  /**
   * Makes the page behind the light inert (not focusable, not clickable, hidden from assistive
   * technology) while a sequence runs, so a keyboard cannot reach what the light covers.
   */
  setInert: (inert: boolean) => void;
  /** Subscribes to the page-level events that mean "look at the clock again". */
  onWake: (
    callback: (event: "visible" | "pageshow" | "popstate" | "focus", persisted: boolean) => void,
  ) => () => void;
  /** Calls back with the scene's life each time it changes. */
  onSceneLife: (callback: (life: SceneLife) => void) => () => void;
}

export interface TransitionRunner {
  start: () => () => void;
}

function hrefOfHouse(houseId: HouseId | null): Route {
  return HOUSES.find((house) => house.id === houseId)?.href ?? ROUTES.square;
}

/**
 * The one owner of time in the door transition (docs/adr/0010). It looks at the machine's sequence
 * and does three things, and nothing else:
 *
 * - raises the timed events the sequence is waiting for (commit, the end of the reveal, the
 *   watchdog) from `setTimeout`, not from animation frames, so a hidden tab cannot stall it;
 * - pushes the route exactly once per committed sequence, after re-checking the state, with the
 *   light written fully opaque first, so no frame can show the page change;
 * - paints the light each frame from the same wall clock the 3D side reads.
 *
 * Everything is level-triggered: after any change, a wake-up or a refused event it just asks the
 * machine again what is due, so a duplicate or late call is harmless. `start` returns the stop
 * function, and a second `start` after a stop (React StrictMode) behaves like the first.
 */
export function createTransitionRunner(deps: RunnerDeps): TransitionRunner {
  const store = useNavigationStore;
  const pushed = new Set<number>();

  function start(): () => void {
    let timer: number | null = null;
    let frame: number | null = null;
    let lastVisibleAtMs = deps.now();

    const clearTimer = () => {
      if (timer !== null) deps.clearTimeout(timer);
      timer = null;
    };

    const paint = (forceOpaque = false) => {
      const { sequence } = store.getState();
      const now = deps.now();
      const waitingSince = sequence?.committedAtMs ?? null;
      const stuck =
        sequence !== null &&
        waitingSince !== null &&
        (sequence.stage === "committed" || sequence.stage === "waiting") &&
        now - waitingSince >= TRANSITION.spinnerAfterMs;
      const opacity = forceOpaque ? 1 : veilAt(sequence, now);
      deps.paint({
        opacity,
        active: sequence !== null,
        // The exit's closing of the door goes on after the light has lifted: it must not keep the
        // screen locked (the walk queue stays locked by the machine's phase).
        blocking:
          sequence !== null &&
          (sequence.stage !== "reveal" || opacity > TRANSITION.veil.releaseOpacity),
        spinner: stuck,
      });
    };

    /** The page behind the light is inert from the cover until the light starts to lift. */
    const syncInert = () => {
      const { sequence } = store.getState();
      deps.setInert(sequence !== null && sequence.stage !== "reveal");
    };

    const loop = () => {
      frame = null;
      paint();
      if (store.getState().sequence !== null) frame = deps.requestFrame(loop);
    };

    const ensureLoop = () => {
      if (store.getState().sequence === null) {
        if (frame !== null) deps.cancelFrame(frame);
        frame = null;
        paint();
      } else if (frame === null) {
        frame = deps.requestFrame(loop);
      }
    };

    const raise = (due: Due, seqId: number) => {
      const state = store.getState();
      if (state.sequence?.seqId !== seqId) return;
      const atMs = deps.now();
      const before = state;
      if (due.kind === "commit") state.dispatch({ type: "SEQUENCE_COMMIT", seqId, atMs });
      else if (due.kind === "painted") state.dispatch({ type: "PAGE_PAINTED", seqId, atMs });
      else if (due.kind === "done") state.dispatch({ type: "SEQUENCE_DONE", seqId, atMs });
      else state.dispatch({ type: "NAV_TIMEOUT", seqId, atMs });
      // A refused event leaves the state as it was, so nothing would ask again: ask in a moment.
      if (store.getState() === before) timer = deps.setTimeout(reconcile, TRANSITION.retryMs);
    };

    function reconcile(): void {
      clearTimer();
      const { sequence } = store.getState();
      const due = nextDue(sequence);
      if (sequence === null || due === null) return;
      // A hidden tab does not count towards the watchdog: give it a fresh grace on return.
      const atMs =
        due.kind === "timeout"
          ? Math.max(due.atMs, lastVisibleAtMs + TRANSITION.watchdogResumeGraceMs)
          : due.atMs;
      if (due.kind === "timeout" && !deps.isVisible()) return;
      timer = deps.setTimeout(
        () => {
          timer = null;
          // The watchdog does not count while the tab is hidden: it is rescheduled, with a fresh
          // grace, when the tab comes back (a throttled timer may fire in a hidden tab).
          if (due.kind === "timeout" && !deps.isVisible()) return;
          raise(due, sequence.seqId);
        },
        Math.max(0, atMs - deps.now()),
      );
    }

    const pushCommitted = (state: NavigationState) => {
      const sequence = state.sequence;
      if (sequence === null) return;
      const { seqId, kind } = sequence;
      const target = state.targetHouseId;
      // Re-check at the moment of the push: the route may have changed since (the back button).
      queueMicrotask(() => {
        const current = store.getState().sequence;
        if (current?.seqId !== seqId || current.stage !== "committed" || pushed.has(seqId)) return;
        pushed.add(seqId);
        paint(true);
        deps.push(kind === "enter" ? hrefOfHouse(target) : ROUTES.square);
      });
    };

    const unsubscribe = store.subscribe((state, previous) => {
      const stage = state.sequence?.stage;
      const seqId = state.sequence?.seqId;
      if (
        stage === "committed" &&
        (previous.sequence?.seqId !== seqId || previous.sequence?.stage !== "committed")
      ) {
        pushCommitted(state);
      }
      // The page is inert until its reveal begins; focus can only move once it is not any more.
      syncInert();
      const arrived =
        state.phase === "inside" && stage === "reveal" && previous.sequence?.stage !== "reveal";
      const exitRevealing =
        state.phase === "exiting" && stage === "reveal" && previous.sequence?.stage !== "reveal";
      if (arrived || exitRevealing) deps.focusMain();
      ensureLoop();
      reconcile();
    });

    const stopWake = deps.onWake((event, persisted) => {
      if (event === "visible") lastVisibleAtMs = deps.now();
      if (event === "pageshow" && persisted) {
        store.getState().dispatch({
          type: "RESYNC",
          pathname: deps.pathname(),
          scene: deps.sceneLife(),
        });
      }
      ensureLoop();
      reconcile();
    });

    const stopScene = deps.onSceneLife((life) => {
      if (life === "dead") store.getState().dispatch({ type: "SCENE_FAILED" });
    });

    syncInert();
    ensureLoop();
    reconcile();

    return () => {
      deps.setInert(false);
      unsubscribe();
      stopWake();
      stopScene();
      clearTimer();
      if (frame !== null) deps.cancelFrame(frame);
      frame = null;
    };
  }

  return { start };
}
