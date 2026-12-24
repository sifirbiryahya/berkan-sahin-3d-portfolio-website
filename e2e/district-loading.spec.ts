import { expect, test, type Page } from "@playwright/test";

import { FAIR_MODELS } from "@/config/models";
import { ACTIVITY_TEXT } from "@/config/usables";

import { SCENE_TIMEOUT_MS, WALK_TIMEOUT_MS, bar, openSquare, scene } from "./helpers";
import { seedSettings } from "./settingsHelpers";

/**
 * A visitor who is in a district before it is built is told so, and "Aletler" comes with the
 * district (stage 19). One of the districts' models is held back by a route, which holds the whole
 * build back (the loader gives a silent download up after `MODEL_STALL`, so the test does not
 * dawdle). A model that fails altogether locks nobody out.
 */

/** A model only a district uses (the square does not wait for it): the fun fair's tent. */
const HELD_MODEL = new RegExp(`/${FAIR_MODELS.tent}(\\.low)?\\.glb$`);

const toolsButton = (page: Page) => page.getByRole("button", { name: ACTIVITY_TEXT.menuLabel });
const loading = (page: Page) => page.locator("[data-district-loading]");

async function goToLunapark(page: Page): Promise<void> {
  await seedSettings(page, { hints: false });
  await openSquare(page);
  await bar(page).getByRole("button", { name: "Bölgeler" }).click();
  await bar(page).locator('[data-district="lunapark"]').click();
  await expect
    .poll(() => scene(page, (probe) => probe.player.district), { timeout: WALK_TIMEOUT_MS })
    .toBe("lunapark");
}

test.describe("a district that is still being built", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);

  test("says it is loading and offers Aletler only once it stands", async ({ page }) => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(HELD_MODEL, async (route) => {
      await held;
      await route.continue();
    });
    await goToLunapark(page);
    await expect(loading(page)).toContainText(ACTIVITY_TEXT.districtLoading);
    await expect(toolsButton(page)).toHaveCount(0);
    release();
    await expect(toolsButton(page)).toBeVisible({ timeout: SCENE_TIMEOUT_MS });
    await expect(loading(page)).toBeEmpty();
  });

  test("does not stay closed when a model cannot be loaded", async ({ page }) => {
    await page.route(HELD_MODEL, (route) => route.abort());
    await goToLunapark(page);
    await expect(toolsButton(page)).toBeVisible({ timeout: SCENE_TIMEOUT_MS });
    await expect(loading(page)).toBeEmpty();
  });
});
