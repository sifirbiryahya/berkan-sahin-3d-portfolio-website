import { expect, test } from "@playwright/test";

import { TIME_OF_DAY_PRESET_HOURS } from "@/config/timeOfDay";

import { SCENE_TIMEOUT_MS, WALK_TIMEOUT_MS, bar, openSquare, scene } from "./helpers";
import { openSettings, seedSettings } from "./settingsHelpers";

/**
 * The living square (stage 11, docs/adr/0016): the swings and the animals can be used, and the
 * time of day follows the settings. The click points come from the scene probe.
 */
test.describe("the living square", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);

  test("in the park, a click on a swing seats the character; a key walk stands it up", async ({
    page,
    isMobile,
  }) => {
    // The swings stand in the park (stage 12A, docs/adr/0019): the character is placed there from
    // the bar's district list (reduced motion: no long walk), once the park has been built.
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openSquare(page);
    await expect
      .poll(() => scene(page, (probe) => probe.districtsBuilt), { timeout: SCENE_TIMEOUT_MS })
      .toBeGreaterThan(0);
    await bar(page).getByRole("button", { name: "Bölgeler" }).click();
    await bar(page).locator('[data-district="park"]').click();
    await expect
      .poll(() => scene(page, (probe) => probe.player.district), { timeout: WALK_TIMEOUT_MS })
      .toBe("park");
    await expect
      .poll(() => scene(page, (probe) => probe.life.swingScreen.visible), {
        timeout: WALK_TIMEOUT_MS,
      })
      .toBe(true);
    const swing = await scene(page, (probe) => probe.life.swingScreen);
    if (isMobile) await page.touchscreen.tap(swing.x, swing.y);
    else await page.mouse.click(swing.x, swing.y);
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("seated");
    expect(await scene(page, (probe) => probe.life.seat)).toMatch(/^swing:/);

    // A key walk ends sitting (off the controls: a letter on a focused button is the button's).
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.down("KeyS");
    await expect.poll(() => scene(page, (probe) => probe.life.activity)).toBe("none");
    await page.keyboard.up("KeyS");
  });

  test("a click on an animal walks over and pets it", async ({ page, isMobile }) => {
    // Under reduced motion the animals rest where they are (a walking one could leave the point
    // between reading it and the click) and the character is placed, not walked.
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openSquare(page);
    const animal = await scene(page, (probe) => probe.life.animalScreen);
    expect(animal.id).not.toBeNull();
    if (isMobile) await page.touchscreen.tap(animal.x, animal.y);
    else await page.mouse.click(animal.x, animal.y);
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("petting");
    expect(await scene(page, (probe) => probe.life.animal)).toBe(animal.id);
  });

  test("the settings switch the square to night and back", async ({ page }) => {
    await seedSettings(page, { timeOfDay: "day", hints: false });
    await openSquare(page);
    expect(await scene(page, (probe) => probe.timeOfDay.hour)).toBe(TIME_OF_DAY_PRESET_HOURS.day);
    expect(await scene(page, (probe) => probe.timeOfDay.night)).toBe(0);

    const dialog = await openSettings(page);
    const group = dialog.getByRole("group", { name: "Günün saati" });
    await group.getByText("Gece", { exact: true }).click();
    await page.keyboard.press("Escape");
    await expect
      .poll(() => scene(page, (probe) => probe.timeOfDay.night), { timeout: SCENE_TIMEOUT_MS })
      .toBe(1);
    expect(await scene(page, (probe) => probe.timeOfDay.hour)).toBe(TIME_OF_DAY_PRESET_HOURS.night);
  });
});
