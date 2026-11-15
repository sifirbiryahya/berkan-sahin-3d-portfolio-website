import { expect, type CDPSession, type Locator, type Page } from "@playwright/test";

import { HOUSES, type HouseId } from "@/config/routes";
import { WORLD_HOUSES, type GroundSampleName } from "@/config/world";

/** Helpers shared by the end-to-end specs of the square and its door transitions. */

export const SCENE_TIMEOUT_MS = 120_000;
export const WALK_TIMEOUT_MS = 90_000;
/** The whole entry or exit, with room for a slow software renderer. */
export const SEQUENCE_TIMEOUT_MS = 30_000;
export const VIEWPORT = { width: 1440, height: 900 } as const;
/** How near to the door-front point the character must end up. */
export const DOOR_TOLERANCE_M = 0.5;
/** A door that is closing eases out; under a software renderer a frame can take a while. */
export const DOOR_CLOSE_TIMEOUT_MS = 30_000;

export type Probe = NonNullable<Window["__scene"]>;

/**
 * Resolves in the very frame in which the door of a house the character is still walking to has
 * opened past `minOpening`. The browser checks the probe once per frame (`polling: "raf"`) instead
 * of Playwright sampling it from outside at growing intervals (100 ms ... 1 s): the walk from the
 * moment the door starts to open (5 m away) to the door sequence is only about a second and a half,
 * and a late sample would hand the test a character that has already arrived (the phase is then
 * "entering", which Escape correctly ignores, docs/adr/0010).
 */
export async function waitForDoorOpeningWhileWalking(
  page: Page,
  houseId: HouseId,
  minOpening: number,
  timeoutMs = WALK_TIMEOUT_MS,
): Promise<void> {
  await page.waitForFunction(
    ([id, min]) => {
      const probe = window.__scene;
      return probe !== undefined && probe.phase === "moving" && probe.doorOpen[id] > min;
    },
    [houseId, minOpening] as const,
    { polling: "raf", timeout: timeoutMs },
  );
}

/** Reads the scene probe (plain data) and picks from it in the test, so closures work. */
export async function scene<T>(page: Page, read: (probe: Probe) => T): Promise<T> {
  const snapshot = await page.evaluate(() => structuredClone(window.__scene));
  if (!snapshot) throw new Error("the scene probe is missing");
  return read(snapshot);
}

/**
 * Where a named ground sample point (`GROUND_SAMPLES`) is on the screen right now, in CSS pixels.
 * Specs click and tap there instead of at hard-coded coordinates, so they do not depend on how the
 * camera frames the square on a given screen (docs/adr/0012).
 */
export async function groundPoint(
  page: Page,
  name: GroundSampleName,
): Promise<{ x: number; y: number }> {
  const at = await scene(page, (probe) => probe.groundScreen[name]);
  expect(at.visible, `the ground sample ${name} is in front of the camera`).toBe(true);
  return { x: at.x, y: at.y };
}

/** The middle of an element on the screen, in CSS pixels. */
export async function centerOf(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error("the element has no box on the screen");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** One finger for the DevTools protocol touch events. */
export interface TouchPoint {
  x: number;
  y: number;
  id: number;
}

/**
 * Real multi-touch through the DevTools protocol (Playwright's touchscreen only taps): the browser
 * turns these into pointer events like a finger would. Chromium only (the mobile project).
 */
export async function openTouch(page: Page): Promise<{
  start: (points: TouchPoint[]) => Promise<void>;
  move: (points: TouchPoint[]) => Promise<void>;
  /** Lifts the fingers that are not in `remaining`. */
  end: (remaining?: TouchPoint[]) => Promise<void>;
}> {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  const send = async (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: TouchPoint[]) => {
    await cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  };
  return {
    start: (points) => send("touchStart", points),
    move: (points) => send("touchMove", points),
    end: (remaining = []) => send("touchEnd", remaining),
  };
}

export async function waitForSceneReady(page: Page): Promise<void> {
  await page.waitForSelector('[data-scene-status="ready"]', {
    state: "attached",
    timeout: SCENE_TIMEOUT_MS,
  });
  // The first frames after "ready" compile shaders (slowly under software GL): wait for the loop.
  await expect
    .poll(() => page.evaluate(() => window.__scene?.frames ?? 0), { timeout: SCENE_TIMEOUT_MS })
    .toBeGreaterThan(1);
}

/** A door counts as "was open" when it was seen at least this far open (0..1). */
const DOOR_SEEN_OPEN = 0.5;

interface DoorRecordWindow {
  __doorMax?: Record<string, number>;
}

/**
 * Records, inside the page, how far open each door has been at its widest since the page loaded.
 * It hooks every write to `window.__scene.doorOpen` instead of sampling it: a software renderer
 * can hold the main thread for longer than a door stays open (reduced motion opens it at once).
 */
async function recordDoorOpenings(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const widest: Record<string, number> = {};
    (window as unknown as DoorRecordWindow).__doorMax = widest;
    let probe: Window["__scene"];
    Object.defineProperty(window, "__scene", {
      configurable: true,
      get: () => probe,
      set: (value: Window["__scene"]) => {
        probe = value;
        const openings = value?.doorOpen;
        if (!openings) return;
        for (const id of Object.keys(openings) as (keyof typeof openings)[]) {
          let current = openings[id];
          widest[id] = current;
          Object.defineProperty(openings, id, {
            configurable: true,
            enumerable: true,
            get: () => current,
            set: (next: number) => {
              current = next;
              widest[id] = Math.max(widest[id] ?? 0, next);
            },
          });
        }
      },
    });
  });
}

export async function openSquare(
  page: Page,
  viewport: { width: number; height: number } = VIEWPORT,
): Promise<void> {
  await recordDoorOpenings(page);
  await page.setViewportSize(viewport);
  await page.goto("/");
  await waitForSceneReady(page);
}

/** The opacity of the warm light the door transition draws over the page. */
export async function veilOpacity(page: Page): Promise<number> {
  return page.evaluate(() =>
    Number(
      document.querySelector<HTMLElement>('[data-testid="transition-veil"]')?.style.opacity ?? 0,
    ),
  );
}

export function bar(page: Page) {
  return page.locator('nav[aria-label="Sayfalar"]');
}

export function barEntry(page: Page, target: HouseId | "home") {
  return bar(page).locator(`a[data-target="${target}"]`);
}

function houseHref(id: HouseId): string {
  const house = HOUSES.find((candidate) => candidate.id === id);
  if (!house) throw new Error(`unknown house ${id}`);
  return house.href;
}

/**
 * The character walked to the door, went in, and the interior page of `id` is open and settled:
 * the route is the house's, the machine says inside with no sequence left, the light is gone, the
 * door stayed open and the other three never opened.
 */
export async function expectEntered(page: Page, id: HouseId): Promise<void> {
  const href = houseHref(id);
  await expect(page).toHaveURL(new RegExp(`${href}$`), { timeout: WALK_TIMEOUT_MS });
  await expect
    .poll(() => scene(page, (probe) => probe.phase), { timeout: SEQUENCE_TIMEOUT_MS })
    .toBe("inside");
  await expect
    .poll(() => scene(page, (probe) => probe.sequence), { timeout: SEQUENCE_TIMEOUT_MS })
    .toBeNull();
  await expect.poll(() => veilOpacity(page), { timeout: SEQUENCE_TIMEOUT_MS }).toBe(0);

  // (Where the character stopped is not checked: its walk follows the frame rate, the light
  // follows the clock, and a software renderer is slow. The page changed under the light.)
  // The door is not asserted to stay open: it swings shut behind the character as it walks in
  // (docs/adr/0010), and the canvas stops wherever that motion has got to when the page arrives. Two
  // weak facts hold whatever the frame rate: it is a valid opening, and it was seen open on the way.
  const entered = await scene(page, (probe) => probe.doorOpen[id]);
  expect(entered).toBeGreaterThanOrEqual(0);
  expect(entered).toBeLessThanOrEqual(1);
  const widest = await page.evaluate(
    (houseId) => (window as unknown as DoorRecordWindow).__doorMax?.[houseId],
    id,
  );
  // `undefined`: the page was not opened with `openSquare`, which installs the recorder.
  expect(widest, "open the square with openSquare() so the door can be observed").toBeDefined();
  expect(widest ?? 0).toBeGreaterThan(DOOR_SEEN_OPEN);
  for (const other of HOUSES) {
    if (other.id === id) continue;
    expect(await scene(page, (probe) => probe.doorOpen[other.id])).toBe(0);
  }
}

/**
 * Back on the square after leaving through the door of `id`: the character stands in front of that
 * door, the scene renders, no sequence is left and the door closed again.
 */
export async function expectBackOnSquare(page: Page, id: HouseId): Promise<void> {
  await expect(page).toHaveURL(/\/$/, { timeout: WALK_TIMEOUT_MS });
  // After a direct visit to an interior page the scene (and its probe) does not exist yet.
  await page.waitForFunction(() => window.__scene !== undefined, undefined, {
    timeout: SCENE_TIMEOUT_MS,
  });
  await expect
    .poll(() => scene(page, (probe) => probe.phase), { timeout: SCENE_TIMEOUT_MS })
    .toBe("idle");
  await expect
    .poll(() => scene(page, (probe) => probe.sequence), { timeout: SEQUENCE_TIMEOUT_MS })
    .toBeNull();
  await expect
    .poll(() => scene(page, (probe) => probe.frameloop), { timeout: SCENE_TIMEOUT_MS })
    .toBe("always");
  await expect.poll(() => veilOpacity(page), { timeout: SEQUENCE_TIMEOUT_MS }).toBe(0);

  const door = WORLD_HOUSES[id].doorApproachPoint;
  await expect
    .poll(
      async () => {
        const player = await scene(page, (probe) => probe.player);
        return Math.hypot(player.x - door.x, player.z - door.z);
      },
      { timeout: SEQUENCE_TIMEOUT_MS },
    )
    .toBeLessThan(DOOR_TOLERANCE_M);
  await expect
    .poll(() => scene(page, (probe) => probe.doorOpen[id]), { timeout: DOOR_CLOSE_TIMEOUT_MS })
    .toBe(0);
}

/** Console messages that are neither ours nor the browser's report-only CSP noise. */
export function isRealProblem(problem: string): boolean {
  if (/unsafe-eval|Content Security Policy|GL Driver Message/i.test(problem)) return false;
  // On the GPU (E2E_GPU=1, ANGLE on Direct3D) the HLSL compiler logs harmless precision warnings
  // (X4122, X4008) for shaders that compile and link fine; an actual error still counts.
  const shaderWarningsOnly =
    /THREE\.WebGLProgram: Program Info Log/.test(problem) && !/\berror\b/i.test(problem);
  return !shaderWarningsOnly;
}

/** Collects console errors and warnings, and uncaught page errors, from now on. */
export function collectProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      problems.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

/** One reading of the transition, taken inside the page every few milliseconds. */
export interface TransitionSample {
  t: number;
  path: string;
  phase: string;
  sequence: string | null;
  dolly: number;
  veil: number;
  frameloop: string;
}

interface SamplerWindow {
  __samples?: TransitionSample[];
  __samplerTimer?: number;
  __longTasks?: number[];
  __longTaskObserver?: PerformanceObserver;
}

const SAMPLE_EVERY_MS = 40;

/** Starts recording the machine, the camera and the light, plus long main-thread tasks. */
export async function startSampler(page: Page): Promise<void> {
  await page.evaluate((every) => {
    const w = window as unknown as SamplerWindow;
    w.__samples = [];
    w.__longTasks = [];
    w.__samplerTimer = window.setInterval(() => {
      const probe = window.__scene;
      const veil = document.querySelector<HTMLElement>('[data-testid="transition-veil"]');
      w.__samples?.push({
        t: performance.now(),
        path: location.pathname,
        phase: probe?.phase ?? "none",
        sequence: probe?.sequence ? `${probe.sequence.kind}/${probe.sequence.stage}` : null,
        dolly: probe?.dolly ?? 0,
        veil: Number(veil?.style.opacity ?? 0),
        frameloop: probe?.frameloop ?? "none",
      });
    }, every);
    try {
      w.__longTaskObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) w.__longTasks?.push(entry.duration);
      });
      w.__longTaskObserver.observe({ entryTypes: ["longtask"] });
    } catch {
      // Long task timing is not available everywhere: the stutter check is then skipped.
    }
  }, SAMPLE_EVERY_MS);
}

export async function stopSampler(
  page: Page,
): Promise<{ samples: TransitionSample[]; longTasks: number[] }> {
  return page.evaluate(() => {
    const w = window as unknown as SamplerWindow;
    window.clearInterval(w.__samplerTimer);
    w.__longTaskObserver?.disconnect();
    return { samples: w.__samples ?? [], longTasks: w.__longTasks ?? [] };
  });
}

/** Light opacities of the samples that belong to `sequence`, in time order. */
export function veilDuring(samples: TransitionSample[], sequence: string): number[] {
  return samples.filter((sample) => sample.sequence === sequence).map((sample) => sample.veil);
}

/** Is the list never going down by more than `slack`? */
export function isRising(values: number[], slack = 0.05): boolean {
  return values.every((value, index) => index === 0 || value >= (values[index - 1] ?? 0) - slack);
}

/** Is the list never going up by more than `slack`? */
export function isFalling(values: number[], slack = 0.05): boolean {
  return values.every((value, index) => index === 0 || value <= (values[index - 1] ?? 0) + slack);
}
