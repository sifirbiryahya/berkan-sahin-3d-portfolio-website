import { expect, test, type Page } from "@playwright/test";

import { GARDEN_USABLES } from "@/config/garden/usables";
import { ACTIVITY_TEXT, SEAT_TEXT, STAND_UP_TEXT } from "@/config/usables";

import { SCENE_TIMEOUT_MS, WALK_TIMEOUT_MS, bar, openSquare, scene } from "./helpers";
import { seedSettings } from "./settingsHelpers";

/**
 * The garden's "Aletler" entry (stage 15 QA, docs/adr/0019): the bench by the fire pit. It is chosen
 * from the keyboard (the menu, then "Kalk" to stand up) and with the mouse (a click on the bench
 * where the probe says it is on the screen). Modelled on the park's spec (`e2e/park.spec.ts`).
 */

const GARDEN_BENCH_ID = "garden-bench";
/** Where the wheel turns (the middle of the canvas), one notch out, and the pause between notches. */
const WHEEL_AT = { x: 720, y: 450 };
const WHEEL_OUT_DELTA = 100;
const WHEEL_STEP_MS = 100;
const CAMERA_SETTLE_MS = 2000;
const districtButton = (page: Page) => bar(page).getByRole("button", { name: "Bölgeler" });
const toolsButton = (page: Page) => page.getByRole("button", { name: "Aletler" });

/** Opens the square, waits for the districts and goes to the garden from the bar's list. */
async function openGarden(page: Page): Promise<void> {
  await openSquare(page);
  await expect
    .poll(() => scene(page, (probe) => probe.districtsBuilt), { timeout: SCENE_TIMEOUT_MS })
    .toBeGreaterThan(0);
  await districtButton(page).click();
  await bar(page).locator('[data-district="garden"]').click();
  await expect
    .poll(() => scene(page, (probe) => probe.player.district), { timeout: WALK_TIMEOUT_MS })
    .toBe("garden");
}

test.describe("the garden's bench", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  test("is the garden's only tool, named in the menu", async ({ page }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openGarden(page);
    const toggle = toolsButton(page);
    await expect(toggle).toBeVisible();
    await toggle.focus();
    await page.keyboard.press("Enter");
    const entry = page.locator(`[data-usable="${GARDEN_BENCH_ID}"]`);
    await expect(entry).toBeFocused();
    await expect(page.locator("[data-usable]")).toHaveCount(GARDEN_USABLES.length);
    await expect(entry).toContainText(GARDEN_USABLES[0]?.label ?? "");
  });

  test("the keyboard: Aletler, Bank, then Kalk", async ({ page }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openGarden(page);
    const toggle = toolsButton(page);
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(`[data-usable="${GARDEN_BENCH_ID}"]`)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(toggle).toBeFocused();
    // The character walks to the bench by the fire pit and sits.
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("seated");
    expect(await scene(page, (probe) => probe.life.seat)).toMatch(/^garden-bench:/);
    await expect(page.getByTestId("activity-status")).toHaveText(SEAT_TEXT.bench.started);

    const standUp = page.getByRole("button", { name: ACTIVITY_TEXT.standUpLabel });
    await expect(standUp).toBeVisible();
    await standUp.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => scene(page, (probe) => probe.life.activity)).toBe("none");
    await expect(page.getByTestId("activity-status")).toHaveText(STAND_UP_TEXT);
    await expect(standUp).toHaveCount(0);
    // The focus did not fall to the page: it is back on the "Aletler" button.
    await expect(toggle).toBeFocused();
  });

  test("a click on the bench seats the character; Kalk stands it up", async ({
    page,
    isMobile,
  }) => {
    // The bench stands behind and beside the arrival point: it comes into view when the camera
    // is pulled back with the wheel (a touch screen has no wheel; the keyboard test covers it).
    test.skip(isMobile, "pulling the camera back needs a mouse wheel");
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openGarden(page);
    await page.mouse.move(WHEEL_AT.x, WHEEL_AT.y);
    await expect
      .poll(
        async () => {
          await page.mouse.wheel(0, WHEEL_OUT_DELTA);
          return scene(page, (probe) => probe.life.usableScreen[GARDEN_BENCH_ID]?.visible);
        },
        { timeout: WALK_TIMEOUT_MS, intervals: [WHEEL_STEP_MS] },
      )
      .toBe(true);
    // The camera eases to the new distance: click where the bench is once it has stopped.
    await page.waitForTimeout(CAMERA_SETTLE_MS);
    const at = await scene(page, (probe) => probe.life.usableScreen[GARDEN_BENCH_ID]);
    if (!at?.visible) throw new Error("no click point for the garden bench");
    await page.mouse.click(at.x, at.y);
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("seated");
    expect(await scene(page, (probe) => probe.life.seat)).toMatch(/^garden-bench:/);

    await page.getByRole("button", { name: ACTIVITY_TEXT.standUpLabel }).click();
    await expect.poll(() => scene(page, (probe) => probe.life.activity)).toBe("none");
    await expect(page.getByTestId("activity-status")).toHaveText(STAND_UP_TEXT);
  });
});
