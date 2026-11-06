import { expect, test, type Page } from "@playwright/test";

import { CAMERA } from "@/config/camera";
import { NAV, NAV_OBSTACLES } from "@/config/navigation";
import { SPAWN_POINT, WORLD_HOUSES } from "@/config/world";
import { distanceToNearest } from "@/three/navigation/shapes";

const SCENE_TIMEOUT_MS = 120_000;
const WALK_TIMEOUT_MS = 60_000;
const VIEWPORT = { width: 1440, height: 900 } as const;
/** Screen points (at the viewport above, camera at the spawn point). */
const CLICKS = {
  plaza: { x: 1000, y: 650 },
  otherPlaza: { x: 300, y: 650 },
  /** The wall of the "about" house straight ahead. */
  houseWall: { x: 610, y: 430 },
  nav: { x: 720, y: 850 },
} as const;
const ARRIVED_TOLERANCE_M = 0.05;
const WHEEL_NOTCHES = 40;
const WHEEL_DELTA = 100;
const ZOOM_SETTLE_MS = 1500;

async function openSquare(page: Page): Promise<void> {
  await page.setViewportSize(VIEWPORT);
  await page.goto("/");
  await page.waitForSelector('[data-scene-status="ready"]', {
    state: "attached",
    timeout: SCENE_TIMEOUT_MS,
  });
  // The first frames after "ready" compile shaders (slowly under software GL): wait for the loop.
  await expect
    .poll(() => page.evaluate(() => window.__scene?.frames ?? 0), { timeout: SCENE_TIMEOUT_MS })
    .toBeGreaterThan(1);
}

type Player = NonNullable<Window["__scene"]>["player"];

function distanceToTarget(state: Player | undefined): number {
  if (!state) throw new Error("the scene probe is missing");
  return Math.hypot(state.x - state.targetX, state.z - state.targetZ);
}

const player = (page: Page) => page.evaluate(() => structuredClone(window.__scene?.player));

async function waitUntilStopped(page: Page): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => window.__scene?.player.moving), { timeout: WALK_TIMEOUT_MS })
    .toBe(false);
}

test.describe("walking with the right mouse button", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 2);
  // Right-click walking is a mouse feature; touch and keyboard paths are in e2e/interaction.spec.ts.
  test.skip(({ isMobile }) => isMobile, "mouse only");

  test("a right click walks the character to the clicked place and stops there", async ({
    page,
  }) => {
    await openSquare(page);
    const start = await player(page);
    expect(start).toMatchObject({ x: SPAWN_POINT.x, z: SPAWN_POINT.z, moving: false });

    await page.mouse.click(CLICKS.plaza.x, CLICKS.plaza.y, { button: "right" });
    await expect.poll(() => page.evaluate(() => window.__scene?.player.moving)).toBe(true);
    await waitUntilStopped(page);

    const end = await player(page);
    expect(end?.moves).toBe(1);
    expect(end?.speed).toBe(0);
    expect(distanceToTarget(end)).toBeLessThan(ARRIVED_TOLERANCE_M);
    expect(
      Math.hypot((end?.x ?? 0) - SPAWN_POINT.x, (end?.z ?? 0) - SPAWN_POINT.z),
    ).toBeGreaterThan(1);
  });

  test("the left button does not move the character", async ({ page }) => {
    await openSquare(page);
    await page.mouse.click(CLICKS.plaza.x, CLICKS.plaza.y, { button: "left" });
    await page.mouse.click(CLICKS.plaza.x, CLICKS.plaza.y, { button: "middle" });
    await page.waitForTimeout(500);
    expect(await player(page)).toMatchObject({ moves: 0, moving: false });
  });

  test("the browser menu is blocked on the canvas only", async ({ page }) => {
    await openSquare(page);
    const prevented = await page.evaluate(() => {
      const fire = (element: Element | null) => {
        const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
        element?.dispatchEvent(event);
        return event.defaultPrevented;
      };
      return {
        canvas: fire(document.querySelector("canvas")),
        menu: fire(document.querySelector("nav")),
        heading: fire(document.querySelector("h1")),
      };
    });
    expect(prevented).toEqual({ canvas: true, menu: false, heading: false });
  });

  test("a right click on the 2D menu does not walk", async ({ page }) => {
    await openSquare(page);
    await page.mouse.click(CLICKS.nav.x, CLICKS.nav.y, { button: "right" });
    await page.waitForTimeout(300);
    expect((await player(page))?.moves).toBe(0);
  });

  test("a click on a house walks to the front of its door, never into the house", async ({
    page,
  }) => {
    await openSquare(page);
    await page.mouse.click(CLICKS.houseWall.x, CLICKS.houseWall.y, { button: "right" });
    await expect.poll(() => page.evaluate(() => window.__scene?.player.moves)).toBe(1);
    const moved = await player(page);
    const target = { x: moved?.targetX ?? 0, z: moved?.targetZ ?? 0 };
    expect(distanceToNearest(target, NAV_OBSTACLES)).toBeGreaterThanOrEqual(NAV.agent.radiusM);
    // In front of the house that was clicked (the wall faces the camera), not behind it.
    const { position, footprint } = WORLD_HOUSES.about;
    expect(target.z).toBeGreaterThan(position.z + footprint.depth / 2);
    expect(target.x).toBeCloseTo(WORLD_HOUSES.about.doorApproachPoint.x, 0);
    expect(target.z).toBeCloseTo(WORLD_HOUSES.about.doorApproachPoint.z, 0);
    // The walk ends at the door and the house opens (the canvas then stops under the light, so the
    // character's own "moving" flag is no longer updated: the page is the thing to wait for).
    await expect(page).toHaveURL(/\/hakkimda$/, { timeout: WALK_TIMEOUT_MS });
  });

  test("a new right click replaces the walk in progress", async ({ page }) => {
    await openSquare(page);
    await page.mouse.click(CLICKS.plaza.x, CLICKS.plaza.y, { button: "right" });
    await expect.poll(() => page.evaluate(() => window.__scene?.player.speed)).toBeGreaterThan(0.5);
    const first = await player(page);

    await page.mouse.click(CLICKS.otherPlaza.x, CLICKS.otherPlaza.y, { button: "right" });
    await expect.poll(() => page.evaluate(() => window.__scene?.player.moves)).toBe(2);
    const second = await player(page);
    expect(second?.targetX).not.toBeCloseTo(first?.targetX ?? 0, 1);

    await waitUntilStopped(page);
    const end = await player(page);
    expect(distanceToTarget(end)).toBeLessThan(ARRIVED_TOLERANCE_M);
    expect(end?.targetX).toBeCloseTo(second?.targetX ?? 0, 3);
  });

  test("the wheel zooms, but only between the limits", async ({ page }) => {
    await openSquare(page);
    await page.mouse.move(VIEWPORT.width / 2, VIEWPORT.height / 2);
    const start = await page.evaluate(() => window.__scene?.zoom);
    expect(start).toBeCloseTo(CAMERA.distance.default, 1);

    for (let i = 0; i < WHEEL_NOTCHES; i += 1) await page.mouse.wheel(0, WHEEL_DELTA);
    await page.waitForTimeout(ZOOM_SETTLE_MS);
    const farthest = await page.evaluate(() => window.__scene?.zoom ?? 0);
    expect(farthest).toBeGreaterThan(CAMERA.distance.default);
    expect(farthest).toBeLessThanOrEqual(CAMERA.distance.max + 0.01);

    for (let i = 0; i < WHEEL_NOTCHES * 2; i += 1) await page.mouse.wheel(0, -WHEEL_DELTA);
    await page.waitForTimeout(ZOOM_SETTLE_MS);
    const nearest = await page.evaluate(() => window.__scene?.zoom ?? 0);
    expect(nearest).toBeLessThan(CAMERA.distance.default);
    expect(nearest).toBeGreaterThanOrEqual(CAMERA.distance.min - 0.01);
  });
});
