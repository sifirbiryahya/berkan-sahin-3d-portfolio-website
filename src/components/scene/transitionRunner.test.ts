import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TRANSITION } from "@/config/transition";
import { useNavigationStore } from "@/store/navigation";
import type { SceneLife } from "@/store/scene";

import { createTransitionRunner, type RunnerDeps, type VeilPaint } from "./transitionRunner";

const { enter, exit } = TRANSITION;

type WakeEvent = Parameters<Parameters<RunnerDeps["onWake"]>[0]>[0];

/** A clock, timers, frames and a router that the test drives by hand. */
function makeWorld(startMs = 1000) {
  let now = startMs;
  let nextHandle = 1;
  let visible = true;
  let life: SceneLife = "ready";
  let pathname = "/";
  const timers = new Map<number, { at: number; callback: () => void }>();
  const frames = new Map<number, () => void>();
  const pushes: string[] = [];
  const paints: VeilPaint[] = [];
  const focuses: number[] = [];
  const inerts: boolean[] = [];
  const wakeListeners = new Set<(event: WakeEvent, persisted: boolean) => void>();
  const sceneListeners = new Set<(life: SceneLife) => void>();
  const order: string[] = [];

  const deps: RunnerDeps = {
    push: (href) => {
      pushes.push(href);
      order.push(`push ${href}`);
    },
    now: () => now,
    paint: (paint) => {
      paints.push(paint);
      if (paint.opacity === 1) order.push("paint 1");
    },
    setTimeout: (callback, delayMs) => {
      const handle = nextHandle++;
      timers.set(handle, { at: now + delayMs, callback });
      return handle;
    },
    clearTimeout: (handle) => {
      timers.delete(handle);
    },
    requestFrame: (callback) => {
      const handle = nextHandle++;
      frames.set(handle, callback);
      return handle;
    },
    cancelFrame: (handle) => {
      frames.delete(handle);
    },
    isVisible: () => visible,
    pathname: () => pathname,
    sceneLife: () => life,
    focusMain: () => {
      focuses.push(now);
    },
    setInert: (value) => {
      inerts.push(value);
    },
    onWake: (callback) => {
      wakeListeners.add(callback);
      return () => wakeListeners.delete(callback);
    },
    onSceneLife: (callback) => {
      sceneListeners.add(callback);
      return () => sceneListeners.delete(callback);
    },
  };

  return {
    deps,
    pushes,
    paints,
    focuses,
    inerts,
    order,
    timers,
    frames,
    setVisible: (value: boolean) => {
      visible = value;
    },
    setPathname: (value: string) => {
      pathname = value;
    },
    setLife: (value: SceneLife) => {
      life = value;
    },
    now: () => now,
    /** Moves the clock forward, running every timer that falls due on the way, in order. */
    advance(ms: number) {
      const target = now + ms;
      for (;;) {
        const due = [...timers.entries()]
          .filter(([, timer]) => timer.at <= target)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (due === undefined) break;
        timers.delete(due[0]);
        now = Math.max(now, due[1].at);
        due[1].callback();
      }
      now = target;
    },
    /** Runs the pending animation frames once. */
    frame() {
      const pending = [...frames.entries()];
      frames.clear();
      for (const [, callback] of pending) callback();
    },
    wake(event: WakeEvent, persisted = false) {
      for (const listener of wakeListeners) listener(event, persisted);
    },
    sceneChanged(value: SceneLife) {
      life = value;
      for (const listener of sceneListeners) listener(value);
    },
    async flush() {
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}

type World = ReturnType<typeof makeWorld>;

const nav = () => useNavigationStore.getState();

/** The character is at the open door of `houseId`; the entry sequence begins now. */
function beginEntry(world: World, houseId: "cv" | "posts" = "cv") {
  nav().dispatch({ type: "NAV_CLICKED", houseId });
  nav().dispatch({ type: "ARRIVED" });
  nav().dispatch({ type: "DOOR_OPENED", atMs: world.now(), reduced: false });
}

/** The page reports its first paint. */
function painted(world: World) {
  const seqId = nav().sequence?.seqId ?? 0;
  nav().dispatch({ type: "PAGE_PAINTED", seqId, atMs: world.now() });
}

function routeChanged(world: World, pathname: string, scene: SceneLife = "ready") {
  nav().dispatch({ type: "ROUTE_CHANGED", pathname, scene, atMs: world.now(), reduced: false });
}

let stop: (() => void) | null = null;
function begin(world: World) {
  stop = createTransitionRunner(world.deps).start();
}

beforeEach(() => {
  useNavigationStore.getState().reset();
});

afterEach(() => {
  stop?.();
  stop = null;
  useNavigationStore.getState().reset();
});

describe("the entry", () => {
  it("pushes the page once the light is opaque, with the light written fully opaque just before", async () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);

    world.advance(enter.commitMs - 50);
    expect(world.pushes).toEqual([]);

    world.advance(60);
    await world.flush();

    expect(nav().sequence?.stage).toBe("committed");
    expect(world.pushes).toEqual(["/cv"]);
    expect(world.order).toEqual(["paint 1", "push /cv"]);
  });

  it("opens the interior page under the light, and focuses it when it arrives", async () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);
    world.advance(enter.commitMs + 10);
    await world.flush();

    routeChanged(world, "/cv");
    expect(nav()).toMatchObject({
      phase: "inside",
      sequence: { stage: "reveal", revealAtMs: null },
    });
    expect(world.focuses).toHaveLength(1);
    // Until the page has painted the light stays, however long that takes.
    world.advance(enter.revealMs * 3);
    expect(nav().sequence?.stage).toBe("reveal");
    expect(veilOf(world)).toBe(1);

    painted(world);
    world.advance(enter.revealMs + 10);
    expect(nav()).toMatchObject({ phase: "inside", sequence: null });
  });

  it("releases the light by itself if the page never reports its first paint", async () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);
    world.advance(enter.commitMs + 10);
    await world.flush();
    routeChanged(world, "/cv");

    world.advance(TRANSITION.paintFallbackMs + 50);

    expect(nav().sequence?.revealAtMs).not.toBeNull();
    world.advance(enter.revealMs + 10);
    expect(nav()).toMatchObject({ phase: "inside", sequence: null });
  });

  it("pushes to the page of the house that was chosen", async () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world, "posts");
    world.advance(enter.commitMs + 10);
    await world.flush();

    expect(world.pushes).toEqual(["/paylasimlar"]);
  });

  it("pushes once even when started twice (StrictMode mounts, unmounts and mounts again)", async () => {
    const world = makeWorld();
    const first = createTransitionRunner(world.deps).start();
    first();
    stop = createTransitionRunner(world.deps).start();
    beginEntry(world);

    world.advance(enter.commitMs + 10);
    await world.flush();
    world.advance(enter.commitMs);
    await world.flush();

    expect(world.pushes).toEqual(["/cv"]);
  });

  it("never pushes when the back button wins the race between the commit and the push", async () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);
    world.advance(enter.commitMs + 10);
    // The commit is in the store; the push waits for a microtask. The browser goes back first.
    routeChanged(world, "/hakkimda");
    await world.flush();

    expect(world.pushes).toEqual([]);
    expect(nav()).toMatchObject({ phase: "inside", sequence: null, targetHouseId: "about" });
  });

  it("drops the timers of a sequence that the route change ended", () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);
    routeChanged(world, "/iletisim");

    expect(world.timers.size).toBe(0);
    world.advance(10_000);
    expect(world.pushes).toEqual([]);
  });

  it("gives up when the pushed page never arrives (the back button pre-empted the push)", async () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);
    world.advance(enter.commitMs + 10);
    await world.flush();

    world.advance(TRANSITION.watchdogMs + 100);

    expect(nav()).toMatchObject({ phase: "idle", sequence: null });
  });

  it("does not count time in a hidden tab against the watchdog, and gives a grace on return", async () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);
    world.advance(enter.commitMs + 10);
    await world.flush();

    world.setVisible(false);
    world.wake("popstate");
    world.advance(TRANSITION.watchdogMs * 3);
    expect(nav().phase).toBe("entering");

    world.setVisible(true);
    world.wake("visible");
    world.advance(TRANSITION.watchdogResumeGraceMs - 100);
    expect(nav().phase).toBe("entering");
    world.advance(200);
    expect(nav().phase).toBe("idle");
  });

  it("does not give up while the tab is hidden, even if its timer still fires there", async () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);
    world.advance(enter.commitMs + 10);
    await world.flush();
    // The tab hides with the watchdog already scheduled; a throttled timer then fires anyway.
    world.setVisible(false);
    world.advance(TRANSITION.watchdogMs + 500);

    expect(nav()).toMatchObject({ phase: "entering", sequence: { stage: "committed" } });
  });

  it("catches up at once when a tab that was hidden comes back late", () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);
    // The tab was frozen: no timer ran, the clock moved on.
    world.timers.clear();
    world.setVisible(true);
    world.advance(0);
    const lateBy = enter.commitMs + 5000;
    const real = world.deps.now;
    world.deps.now = () => real() + lateBy;
    world.wake("visible");
    world.advance(0);

    expect(nav().sequence?.stage).toBe("committed");
  });
});

/** The opacity the runner last painted. */
function veilOf(world: World): number {
  return world.paints.at(-1)?.opacity ?? -1;
}

describe("the light", () => {
  it("paints every frame while a sequence runs, rising with the clock, and stops afterwards", () => {
    const world = makeWorld();
    begin(world);
    expect(world.frames.size).toBe(0);

    beginEntry(world);
    expect(world.frames.size).toBe(1);
    world.advance(enter.veilStartMs + enter.veilMs / 2);
    world.frame();
    const painted = world.paints.at(-1);
    expect(painted?.active).toBe(true);
    expect(painted?.opacity).toBeGreaterThan(0.3);
    expect(painted?.opacity).toBeLessThan(0.7);

    routeChanged(world, "/hakkimda");
    world.frame();
    expect(world.paints.at(-1)).toMatchObject({ opacity: 0, active: false });
    expect(world.frames.size).toBe(0);
  });

  it("shows a progress mark when the pushed page is slow to arrive", async () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);
    world.advance(enter.commitMs + 10);
    await world.flush();

    world.frame();
    expect(world.paints.at(-1)?.spinner).toBe(false);
    world.advance(TRANSITION.spinnerAfterMs + 10);
    world.frame();
    expect(world.paints.at(-1)?.spinner).toBe(true);
  });
});

describe("the exit", () => {
  function startExit(world: World) {
    beginEntry(world);
    world.advance(enter.commitMs + 10);
    routeChanged(world, "/cv");
    painted(world);
    world.advance(enter.revealMs + 10);
    nav().dispatch({ type: "BACK", atMs: world.now(), reduced: false });
  }

  it("covers the interior, then pushes the square", async () => {
    const world = makeWorld();
    begin(world);
    startExit(world);
    expect(nav()).toMatchObject({ phase: "exiting", sequence: { stage: "cover" } });
    world.pushes.length = 0;

    world.advance(exit.coverMs + 10);
    await world.flush();

    expect(world.pushes).toEqual(["/"]);
    expect(nav().sequence?.stage).toBe("committed");
  });

  it("waits for the scene behind the light when the square arrives", async () => {
    const world = makeWorld();
    begin(world);
    startExit(world);
    world.advance(exit.coverMs + 10);
    await world.flush();

    routeChanged(world, "/", "pending");
    expect(nav().sequence?.stage).toBe("waiting");
    world.advance(30_000);
    expect(nav().sequence?.stage).toBe("waiting");
  });

  it("hands the visitor the 2D menu when the scene turns out to be dead", async () => {
    const world = makeWorld();
    begin(world);
    startExit(world);
    world.advance(exit.coverMs + 10);
    await world.flush();
    routeChanged(world, "/", "pending");

    world.sceneChanged("dead");

    expect(nav()).toMatchObject({ phase: "idle", sequence: null });
  });

  it("does not raise SCENE_FAILED for a scene that is merely loading", () => {
    const world = makeWorld();
    begin(world);
    startExit(world);
    world.sceneChanged("pending");
    world.sceneChanged("ready");

    expect(nav().phase).toBe("exiting");
  });

  it("lets go of the screen once the light has lifted, while the sequence (the door) goes on", () => {
    const world = makeWorld();
    begin(world);
    startExit(world);
    const seqId = nav().sequence?.seqId ?? 0;
    world.frame();
    // The cover rises over the interior: it takes the clicks from the first frame on.
    expect(world.paints.at(-1)).toMatchObject({ active: true, blocking: true });
    world.advance(exit.coverMs + 10);
    routeChanged(world, "/");
    world.frame();
    expect(world.paints.at(-1)).toMatchObject({ opacity: 1, active: true, blocking: true });

    nav().dispatch({ type: "SCENE_READY", atMs: world.now() });
    world.frame();
    // The reveal has just begun: the light is still (nearly) opaque and still blocks.
    expect(world.paints.at(-1)?.blocking).toBe(true);

    world.advance(exit.revealMs + 10);
    world.frame();
    // The light is gone; the character is still closing the door, and the machine says so.
    expect(world.paints.at(-1)).toMatchObject({ opacity: 0, active: true, blocking: false });
    expect(nav()).toMatchObject({ phase: "exiting", sequence: { seqId, stage: "reveal" } });
  });

  it("releases the screen as soon as the lifting light is below the release opacity", () => {
    const world = makeWorld();
    begin(world);
    startExit(world);
    world.advance(exit.coverMs + 10);
    routeChanged(world, "/");
    nav().dispatch({ type: "SCENE_READY", atMs: world.now() });

    const blockedAt: boolean[] = [];
    const stepMs = 20;
    for (let elapsed = 0; elapsed <= exit.revealMs; elapsed += stepMs) {
      world.frame();
      const paint = world.paints.at(-1);
      expect(paint?.blocking).toBe((paint?.opacity ?? 0) > TRANSITION.veil.releaseOpacity);
      blockedAt.push(paint?.blocking ?? true);
      world.advance(stepMs);
    }
    // It blocks first and lets go before the end of the reveal, and never blocks again.
    expect(blockedAt[0]).toBe(true);
    expect(blockedAt.at(-1)).toBe(false);
    expect(blockedAt.slice(blockedAt.indexOf(false)).every((blocked) => !blocked)).toBe(true);
  });

  it("moves focus to the square when its reveal begins, not at the end (no focus gap)", () => {
    const world = makeWorld();
    begin(world);
    startExit(world);
    const seqId = nav().sequence?.seqId ?? 0;
    world.advance(exit.coverMs + 10);
    routeChanged(world, "/");
    world.focuses.length = 0;
    expect(world.inerts.at(-1)).toBe(true);

    nav().dispatch({ type: "SCENE_READY", atMs: world.now() });

    expect(world.focuses).toHaveLength(1);
    expect(world.inerts.at(-1)).toBe(false);

    world.advance(exit.doneMs + 10);
    nav().dispatch({ type: "SEQUENCE_DONE", seqId, atMs: world.now() });
    expect(nav().phase).toBe("idle");
    // Nothing steals the focus a second time while the visitor may have moved it.
    expect(world.focuses).toHaveLength(1);
  });
});

describe("a page restored from the browser's cache", () => {
  it("resynchronises the machine with the address", () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);
    world.setPathname("/iletisim");

    world.wake("pageshow", true);

    expect(nav()).toMatchObject({ phase: "inside", targetHouseId: "contact", sequence: null });
  });

  it("ignores a pageshow that is not a restore", () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);
    world.setPathname("/iletisim");

    world.wake("pageshow", false);

    expect(nav().phase).toBe("entering");
  });
});

describe("stopping", () => {
  it("removes its timers, frames and listeners", () => {
    const world = makeWorld();
    const off = createTransitionRunner(world.deps).start();
    beginEntry(world);
    off();

    expect(world.timers.size).toBe(0);
    expect(world.frames.size).toBe(0);
    world.wake("visible");
    world.advance(10_000);
    expect(nav().sequence?.stage).toBe("run");
  });
});

describe("the page behind the light", () => {
  it("is inert from the start of the sequence until the light begins to lift, and then again free", async () => {
    const world = makeWorld();
    begin(world);
    expect(world.inerts.at(-1)).toBe(false);

    beginEntry(world);
    expect(world.inerts.at(-1)).toBe(true);
    world.advance(enter.commitMs + 10);
    await world.flush();
    expect(world.inerts.at(-1)).toBe(true);

    routeChanged(world, "/cv");
    expect(world.inerts.at(-1)).toBe(false);
    painted(world);
    world.advance(enter.revealMs + 10);
    expect(world.inerts.at(-1)).toBe(false);
  });

  it("is free again when the runner stops mid-sequence (nothing may stay locked)", () => {
    const world = makeWorld();
    const off = createTransitionRunner(world.deps).start();
    beginEntry(world);
    expect(world.inerts.at(-1)).toBe(true);

    off();

    expect(world.inerts.at(-1)).toBe(false);
  });

  it("is free before focus moves to the page that has just arrived", async () => {
    const world = makeWorld();
    begin(world);
    beginEntry(world);
    world.advance(enter.commitMs + 10);
    await world.flush();
    const inertAtFocus: boolean[] = [];
    const real = world.deps.focusMain;
    world.deps.focusMain = () => {
      inertAtFocus.push(world.inerts.at(-1) ?? true);
      real();
    };

    routeChanged(world, "/cv");

    expect(inertAtFocus).toEqual([false]);
  });
});
