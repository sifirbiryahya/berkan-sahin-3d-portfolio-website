import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { CHARACTER } from "@/config/character";
import { DISTRICTS, OPEN_DISTRICTS, type DistrictId } from "@/config/districts";
import {
  DISTRICT_ATLAS_GROUPS,
  DISTRICT_MODEL_IDS,
  WORLD_MODEL_IDS,
  modelEntry,
  modelUrl,
} from "@/config/models";
import { SPAWN_POINT } from "@/config/world";

import { SCENE_TIMEOUT_MS, WALK_TIMEOUT_MS, bar, openSquare, scene } from "./helpers";
import { AXE_TAGS, seedSettings } from "./settingsHelpers";

/**
 * The districts of the expanding world (stage 12A, docs/adr/0019): the "Bölgeler" list in the bar
 * takes the character to every open district, from the mouse and from the keyboard, the keys walk
 * it outdoors, and the districts are built after the square.
 */

/** A window of 1280 by 1024 at 400% zoom (WCAG 1.4.10). */
const ZOOMED_WINDOW = { width: 320, height: 256 };

const menuButton = (page: Page) => bar(page).getByRole("button", { name: "Bölgeler" });

/** The districts are built after the square is ready: wait for all of them. */
async function waitForDistricts(page: Page): Promise<void> {
  await expect
    .poll(() => scene(page, (probe) => probe.districtsBuilt), { timeout: SCENE_TIMEOUT_MS })
    .toBe(OPEN_DISTRICTS.length);
}

async function expectInDistrict(page: Page, id: DistrictId): Promise<void> {
  await expect
    .poll(() => scene(page, (probe) => probe.player.district), { timeout: WALK_TIMEOUT_MS })
    .toBe(id);
}

test.describe("the districts", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 2);

  test("the districts' models are not asked for until the square is ready", async ({ page }) => {
    await seedSettings(page, { hints: false });
    // The moment of "ready" and every request are timed inside the page, on one clock: seen from
    // the test, a request made right after "ready" could look as if it came before.
    await page.addInitScript(() => {
      performance.setResourceTimingBufferSize(2000);
      const observer = new MutationObserver(() => {
        if (!document.querySelector('[data-scene-status="ready"]')) return;
        (window as unknown as { __readyAt: number }).__readyAt = performance.now();
        observer.disconnect();
      });
      observer.observe(document, { subtree: true, childList: true, attributes: true });
    });
    await openSquare(page);
    await waitForDistricts(page);
    const { readyAt, requests } = await page.evaluate(() => ({
      readyAt: (window as unknown as { __readyAt?: number }).__readyAt,
      requests: performance
        .getEntriesByType("resource")
        .map(({ name, startTime }) => ({ path: new URL(name).pathname, startTime })),
    }));
    if (readyAt === undefined) throw new Error("the scene was never seen ready");
    // Every file only the districts draw (either tier's variant), and their atlas pictures.
    const files = DISTRICT_MODEL_IDS.filter((id) => !WORLD_MODEL_IDS.includes(id)).map((id) => {
      const entry = modelEntry(id);
      if (!entry) throw new Error(`${id} is not in the manifest`);
      return new Set([modelUrl(entry, "low"), modelUrl(entry, "medium")]);
    });
    const early = requests.filter(({ startTime }) => startTime < readyAt);
    for (const urls of files) {
      expect(requests.some(({ path }) => urls.has(path))).toBe(true);
      expect(early.filter(({ path }) => urls.has(path))).toEqual([]);
    }
    const atlas = new RegExp(`^/models/atlas/(${DISTRICT_ATLAS_GROUPS.join("|")})-`);
    expect(requests.some(({ path }) => atlas.test(path))).toBe(true);
    expect(early.filter(({ path }) => atlas.test(path))).toEqual([]);
  });

  test("the list in the bar walks the character into each open district", async ({ page }) => {
    // Placed, not walked, under reduced motion: the long walks would only slow the test down.
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openSquare(page);
    await waitForDistricts(page);
    for (const district of OPEN_DISTRICTS) {
      await menuButton(page).click();
      await expect(menuButton(page)).toHaveAttribute("aria-expanded", "true");
      await bar(page).locator(`[data-district="${district.id}"]`).click();
      await expectInDistrict(page, district.id);
      const { x, z } = await scene(page, (probe) => probe.player);
      expect(x).toBeCloseTo(DISTRICTS[district.id].arrival.x, 1);
      expect(z).toBeCloseTo(DISTRICTS[district.id].arrival.z, 1);
      await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false");
    }
  });

  test("a walk to a district runs there along the paths", async ({ page }) => {
    await seedSettings(page, { hints: false });
    await openSquare(page);
    await waitForDistricts(page);
    await menuButton(page).click();
    await bar(page).locator('[data-district="garden"]').click();
    // A long walk is run: faster than the top walking speed at some point.
    await expect
      .poll(() => scene(page, (probe) => probe.player.speed), { timeout: WALK_TIMEOUT_MS })
      .toBeGreaterThan(CHARACTER.motion.maxSpeedMps + 0.5);
    await expectInDistrict(page, "garden");
  });

  test("the keyboard opens the list, moves in it, chooses, and Escape closes it", async ({
    page,
  }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openSquare(page);
    await waitForDistricts(page);
    await menuButton(page).focus();
    await page.keyboard.press("Enter");
    const first = OPEN_DISTRICTS[0];
    const second = OPEN_DISTRICTS[1];
    if (!first || !second) throw new Error("two districts are open in stage 12A");
    await expect(page.locator(`[data-district="${first.id}"]`)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menuButton(page)).toBeFocused();
    await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false");

    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator(`[data-district="${second.id}"]`)).toBeFocused();
    await page.keyboard.press("Enter");
    await expectInDistrict(page, second.id);
    await expect(menuButton(page)).toBeFocused();

    // The garden is chosen with the keys too: open the list, arrow down to it, Enter.
    const gardenIndex = OPEN_DISTRICTS.findIndex((district) => district.id === "garden");
    if (gardenIndex < 0) throw new Error("the garden is an open district");
    await page.keyboard.press("Enter");
    await expect(page.locator(`[data-district="${first.id}"]`)).toBeFocused();
    for (let step = 0; step < gardenIndex; step += 1) await page.keyboard.press("ArrowDown");
    await expect(page.locator('[data-district="garden"]')).toBeFocused();
    await page.keyboard.press("Enter");
    await expectInDistrict(page, "garden");
    await expect(menuButton(page)).toBeFocused();
  });

  test("the keys walk the character; a letter on a focused button does not", async ({ page }) => {
    await seedSettings(page, { hints: false });
    await openSquare(page);
    // A letter while a bar entry has the focus is the entry's (WCAG 2.1.4): nothing walks.
    await menuButton(page).focus();
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(400);
    await page.keyboard.up("KeyW");
    expect((await scene(page, (probe) => probe.player)).z).toBeCloseTo(SPAWN_POINT.z, 3);

    // Off the controls W walks away from the camera (north, -z) and S back towards it.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.down("KeyW");
    await expect
      .poll(() => scene(page, (probe) => probe.player.z), { timeout: WALK_TIMEOUT_MS })
      .toBeLessThan(SPAWN_POINT.z - 1);
    await page.keyboard.up("KeyW");
    // The arrows walk on a focused control (it does not use them itself).
    await menuButton(page).focus();
    const before = (await scene(page, (probe) => probe.player)).z;
    await page.keyboard.down("ArrowDown");
    await expect
      .poll(() => scene(page, (probe) => probe.player.z), { timeout: WALK_TIMEOUT_MS })
      .toBeGreaterThan(before + 0.5);
    await page.keyboard.up("ArrowDown");
  });

  test("the letters can be turned off in the settings; the arrows still walk (WCAG 2.1.4)", async ({
    page,
  }) => {
    await seedSettings(page, { hints: false, letterKeys: false });
    await openSquare(page);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(400);
    await page.keyboard.up("KeyW");
    expect((await scene(page, (probe) => probe.player)).z).toBeCloseTo(SPAWN_POINT.z, 3);
    await page.keyboard.down("ArrowUp");
    await expect
      .poll(() => scene(page, (probe) => probe.player.z), { timeout: WALK_TIMEOUT_MS })
      .toBeLessThan(SPAWN_POINT.z - 1);
    await page.keyboard.up("ArrowUp");
  });

  test("every entry of the list can be seen while it has the focus at 400% zoom", async ({
    page,
  }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openSquare(page);
    await page.setViewportSize(ZOOMED_WINDOW);
    await menuButton(page).focus();
    await page.keyboard.press("Enter");
    for (const { id } of OPEN_DISTRICTS) {
      const entry = bar(page).locator(`[data-district="${id}"]`);
      await expect(entry).toBeFocused();
      await expect(entry).toBeInViewport({ ratio: 1 });
      await page.keyboard.press("ArrowDown");
    }
  });

  test("the open list passes axe", async ({ page }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openSquare(page);
    await menuButton(page).click();
    const results = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
    expect(results.violations).toEqual([]);
  });
});
