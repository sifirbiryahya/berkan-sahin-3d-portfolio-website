import { expect, test, type Page } from "@playwright/test";

import { CAMERA } from "@/config/camera";
import { CHARACTER } from "@/config/character";

import {
  SCENE_TIMEOUT_MS,
  WALK_TIMEOUT_MS,
  groundPoint,
  openSquare,
  openTouch,
  scene,
  type TouchPoint,
} from "./helpers";

interface Point {
  x: number;
  y: number;
}

/**
 * Touch controls (stage 9, docs/adr/0012) on the phone project: a tap and a still long press walk,
 * two fingers pinch the camera and never walk, the page never zooms and the canvas area is not
 * scrollable or selectable. Fingers come from the DevTools protocol, so they are real pointer events.
 */

const PHONE_VIEWPORT = { width: 393, height: 727 } as const;
/** Held this long by the test; the page sees it a few hundred ms longer (a loaded renderer), still under the limit. */
const LONG_PRESS_MS = 250;
const PINCH_STEPS = 6;
const PINCH_START_PX = 60;
const ZOOM_SETTLE_MS = 1500;
const NO_SCALE = 1;
const PINCHES_TO_THE_LIMIT = 4;

test.describe("touch controls on a phone", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);
  test.skip(({ isMobile }) => !isMobile, "touch screen only");

  async function zoom(page: Page): Promise<number> {
    return scene(page, (probe) => probe.zoom);
  }

  async function pageScale(page: Page): Promise<number> {
    return page.evaluate(() => window.visualViewport?.scale ?? 1);
  }

  /**
   * Two fingers that move from one pair of places to another. They start on free ground (a finger
   * that lands on a label belongs to the label), so the pairs come from the ground samples.
   */
  async function pinch(page: Page, from: readonly Point[], to: readonly Point[]): Promise<void> {
    const touch = await openTouch(page);
    const fingers = (progress: number): TouchPoint[] =>
      from.map((start, index) => {
        const end = to[index] ?? start;
        return {
          x: start.x + (end.x - start.x) * progress,
          y: start.y + (end.y - start.y) * progress,
          id: index + 1,
        };
      });
    await touch.start(fingers(0));
    for (let step = 1; step <= PINCH_STEPS; step += 1)
      await touch.move(fingers(step / PINCH_STEPS));
    await touch.end();
  }

  /** The two places a pinch spreads to (or closes from): the west and the east ground samples. */
  async function spread(page: Page): Promise<{ apart: Point[]; together: Point[] }> {
    const west = await groundPoint(page, "plazaWest");
    const east = await groundPoint(page, "plazaEast");
    const middle = { x: (west.x + east.x) / 2, y: (west.y + east.y) / 2 };
    return {
      apart: [west, east],
      together: [
        { x: middle.x - PINCH_START_PX / 2, y: middle.y },
        { x: middle.x + PINCH_START_PX / 2, y: middle.y },
      ],
    };
  }

  test("a tap on the ground walks the character there", async ({ page }) => {
    await openSquare(page, PHONE_VIEWPORT);
    const ground = await groundPoint(page, "plazaEast");

    await page.touchscreen.tap(ground.x, ground.y);

    await expect.poll(() => scene(page, (probe) => probe.player.moves)).toBe(1);
  });

  test("a press held a while but kept still also walks the character there", async ({ page }) => {
    await openSquare(page, PHONE_VIEWPORT);
    const ground = await groundPoint(page, "plazaWest");
    const touch = await openTouch(page);

    await touch.start([{ x: ground.x, y: ground.y, id: 1 }]);
    await page.waitForTimeout(LONG_PRESS_MS);
    await touch.end();

    await expect.poll(() => scene(page, (probe) => probe.player.moves)).toBe(1);
  });

  test("two fingers never walk the character, whichever lifts first", async ({ page }) => {
    await openSquare(page, PHONE_VIEWPORT);
    const ground = await groundPoint(page, "plazaEast");
    const first = { x: ground.x, y: ground.y, id: 1 };
    const second = { x: ground.x + PINCH_START_PX, y: ground.y, id: 2 };
    const touch = await openTouch(page);

    await touch.start([first, second]);
    await touch.end([first]);
    await touch.end();
    await page.waitForTimeout(400);

    expect(await scene(page, (probe) => probe.player.moves)).toBe(0);
  });

  test("a pinch zooms between the limits and never zooms the page", async ({ page }) => {
    await openSquare(page, PHONE_VIEWPORT);
    const start = await zoom(page);
    expect(start).toBeCloseTo(CAMERA.distance.default, 1);

    // Spread the fingers again and again: closer, down to the nearest zoom and no further.
    const { apart, together } = await spread(page);
    for (let i = 0; i < PINCHES_TO_THE_LIMIT; i += 1) await pinch(page, together, apart);
    await page.waitForTimeout(ZOOM_SETTLE_MS);
    const near = await zoom(page);
    expect(near).toBeLessThan(start);
    expect(near).toBeGreaterThanOrEqual(CAMERA.distance.min - 0.01);

    // Bring them together again and again: out, and never beyond the farthest zoom.
    for (let i = 0; i < PINCHES_TO_THE_LIMIT * 2; i += 1) await pinch(page, apart, together);
    await page.waitForTimeout(ZOOM_SETTLE_MS);
    const far = await zoom(page);
    expect(far).toBeGreaterThan(near);
    expect(far).toBeLessThanOrEqual(CAMERA.distance.max + 0.01);

    expect(await pageScale(page)).toBe(NO_SCALE);
    expect(await scene(page, (probe) => probe.player.moves)).toBe(0);
  });

  test("a double tap does not zoom the page", async ({ page }) => {
    await openSquare(page, PHONE_VIEWPORT);
    const ground = await groundPoint(page, "plazaEast");

    await page.touchscreen.tap(ground.x, ground.y);
    await page.touchscreen.tap(ground.x, ground.y);
    await page.waitForTimeout(400);

    expect(await pageScale(page)).toBe(NO_SCALE);
  });

  test("the scene area is not scrollable, selectable or highlighted by a finger", async ({
    page,
  }) => {
    await openSquare(page, PHONE_VIEWPORT);
    const style = await page.locator("[data-scene-status]").evaluate((element) => {
      const css = getComputedStyle(element);
      return {
        touchAction: css.touchAction,
        overscroll: css.overscrollBehaviorY,
        userSelect: css.userSelect,
        highlight: css.getPropertyValue("-webkit-tap-highlight-color"),
      };
    });
    expect(style.touchAction).toBe("none");
    expect(style.overscroll).toBe("none");
    expect(style.userSelect).toBe("none");
    expect(style.highlight).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
  });

  test("the long-press menu of the browser is blocked on the canvas", async ({ page }) => {
    await openSquare(page, PHONE_VIEWPORT);
    const prevented = await page.evaluate(() => {
      const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
      document.querySelector("canvas")?.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(prevented).toBe(true);
  });

  test("the beacon marks the character on a phone held upright", async ({ page }) => {
    await openSquare(page, PHONE_VIEWPORT);
    const character = await scene(page, (probe) => probe.characterScreen);
    expect(character.heightPx).toBeLessThan(CHARACTER.beacon.showBelowPx);
    expect(character.beacon).toBe(true);
  });
});
