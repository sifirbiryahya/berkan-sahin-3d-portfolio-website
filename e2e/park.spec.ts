import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { PARK_APPARATUS } from "@/config/park";
import { ACTIVITY_TEXT, STAND_UP_TEXT } from "@/config/usables";

import { SCENE_TIMEOUT_MS, WALK_TIMEOUT_MS, bar, openSquare, scene } from "./helpers";
import { AXE_TAGS, seedSettings } from "./settingsHelpers";

/**
 * The park (stage 12C, docs/adr/0019): its things can be used with the mouse (a click walks the
 * character there and it sits, or climbs and slides, or hangs and crosses the monkey bars) and
 * from the keyboard ("Aletler" in the bar, then "Kalk" to stand up). The click points come from the
 * scene probe (`life.usableScreen`).
 */

const districtButton = (page: Page) => bar(page).getByRole("button", { name: "Bölgeler" });
// Above the bar, beside "Kalk" (not in the bar: a seventh entry would not fit a phone).
const toolsButton = (page: Page) => page.getByRole("button", { name: "Aletler" });

/** Opens the square, waits for the districts and goes to the park from the bar's list. */
async function openPark(page: Page): Promise<void> {
  await openSquare(page);
  await expect
    .poll(() => scene(page, (probe) => probe.districtsBuilt), { timeout: SCENE_TIMEOUT_MS })
    .toBeGreaterThan(0);
  await districtButton(page).click();
  await bar(page).locator('[data-district="park"]').click();
  await expect
    .poll(() => scene(page, (probe) => probe.player.district), { timeout: WALK_TIMEOUT_MS })
    .toBe("park");
}

/** Clicks (or taps) a thing of the park where the probe says it is on the screen. */
async function clickUsable(page: Page, id: string, isMobile: boolean): Promise<void> {
  await expect
    .poll(() => scene(page, (probe) => probe.life.usableScreen[id]?.visible), {
      timeout: WALK_TIMEOUT_MS,
    })
    .toBe(true);
  const at = await scene(page, (probe) => probe.life.usableScreen[id]);
  if (!at) throw new Error(`no click point for ${id}`);
  if (isMobile) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
}

/** Where the route of an apparatus ends (the character stands there afterwards). */
function exitOf(id: string): { x: number; z: number } {
  const apparatus = PARK_APPARATUS.find((candidate) => candidate.id === id);
  const last = apparatus?.route.steps[apparatus.route.steps.length - 1];
  if (!last) throw new Error(`no route for ${id}`);
  return { x: last.to.x, z: last.to.z };
}

const EXIT_TOLERANCE_M = 0.6;

test.describe("the park", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  test("a click on the seesaw seats the character; a key walk stands it up", async ({
    page,
    isMobile,
  }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openPark(page);
    await clickUsable(page, "seesaw", isMobile);
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("seated");
    expect(await scene(page, (probe) => probe.life.seat)).toMatch(/^seesaw:/);
    expect(await scene(page, (probe) => probe.life.posture)).toBe("seesaw");

    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.down("KeyS");
    await expect.poll(() => scene(page, (probe) => probe.life.activity)).toBe("none");
    await page.keyboard.up("KeyS");
  });

  test("a click on the slide: the character climbs, slides and stands at the foot", async ({
    page,
    isMobile,
  }) => {
    await seedSettings(page, { hints: false });
    await openPark(page);
    await clickUsable(page, "slide", isMobile);
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("using");
    expect(await scene(page, (probe) => probe.life.apparatus)).toBe("slide");
    // The ladder takes a few seconds: the climbing body is seen on it.
    await expect
      .poll(() => scene(page, (probe) => probe.life.posture), {
        timeout: WALK_TIMEOUT_MS,
        intervals: [50],
      })
      .toBe("climb");
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("none");
    const exit = exitOf("slide");
    const player = await scene(page, (probe) => probe.player);
    expect(Math.hypot(player.x - exit.x, player.z - exit.z)).toBeLessThan(EXIT_TOLERANCE_M);
    await expect(page.getByTestId("activity-status")).toHaveText("Kaydıraktan kayıldı.");
  });

  test("a click on the monkey bars: the character hangs, crosses and drops at the far end", async ({
    page,
    isMobile,
  }) => {
    await seedSettings(page, { hints: false });
    await openPark(page);
    await clickUsable(page, "monkey-bars", isMobile);
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("using");
    expect(await scene(page, (probe) => probe.life.apparatus)).toBe("monkey-bars");
    await expect
      .poll(() => scene(page, (probe) => probe.life.posture), {
        timeout: WALK_TIMEOUT_MS,
        intervals: [100],
      })
      .toBe("hang");
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("none");
    const exit = exitOf("monkey-bars");
    const player = await scene(page, (probe) => probe.player);
    expect(Math.hypot(player.x - exit.x, player.z - exit.z)).toBeLessThan(EXIT_TOLERANCE_M);
  });

  test("the keyboard: Aletler, Tahterevalli, then Kalk", async ({ page }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openPark(page);
    const toggle = toolsButton(page);
    await expect(toggle).toBeVisible();
    // The list opens on the first thing; the arrows move to the seesaw; Enter chooses it.
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-usable="swing"]')).toBeFocused();
    const seesawIndex = 3;
    for (let step = 0; step < seesawIndex; step += 1) await page.keyboard.press("ArrowDown");
    await expect(page.locator('[data-usable="seesaw"]')).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(toggle).toBeFocused();
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("seated");
    await expect(page.getByTestId("activity-status")).toHaveText("Tahterevalliye binildi.");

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

  test("Escape stands the character up too", async ({ page }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openPark(page);
    await toolsButton(page).focus();
    await page.keyboard.press("Enter");
    await page.locator('[data-usable="bench"]').focus();
    await page.keyboard.press("Enter");
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("seated");
    await page.keyboard.press("Escape");
    await expect.poll(() => scene(page, (probe) => probe.life.activity)).toBe("none");
  });

  test("the menu is only in the park, and the open list and the stand-up button pass axe", async ({
    page,
  }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openSquare(page);
    await expect(toolsButton(page)).toHaveCount(0);
    await expect
      .poll(() => scene(page, (probe) => probe.districtsBuilt), { timeout: SCENE_TIMEOUT_MS })
      .toBeGreaterThan(0);
    await districtButton(page).click();
    await bar(page).locator('[data-district="park"]').click();
    await expect
      .poll(() => scene(page, (probe) => probe.player.district), { timeout: WALK_TIMEOUT_MS })
      .toBe("park");
    await toolsButton(page).click();
    const open = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
    expect(open.violations).toEqual([]);
    await page.locator('[data-usable="bench"]').click();
    await expect(page.getByRole("button", { name: ACTIVITY_TEXT.standUpLabel })).toBeVisible();
    const seated = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
    expect(seated.violations).toEqual([]);
  });
});
