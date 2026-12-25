import { expect, test, type Locator, type Page } from "@playwright/test";

import { OPEN_DISTRICTS } from "@/config/districts";

import { openSettings, seedSettings, settingsDialog } from "./settingsHelpers";

/**
 * The "Kalite" and "Hareketi azalt" settings reach the 3D scene (docs/adr/0011 addendum): a manual
 * tier is locked (the performance monitor never moves it, not even to step up on a fast machine),
 * it applies live, the world is rebuilt for it in the background, and the motion setting turns the
 * composer off like the operating system's request does.
 */

const SCENE_TIMEOUT_MS = 120_000;
const READY = '[data-scene-status="ready"]';
/** Long enough for the monitor to have armed itself and stepped a tier (it arms a few seconds after "ready"). */
const LOCK_HOLD_MS = 10_000;
const GL_ERROR = /GL_INVALID|WebGL:|GL ERROR/i;
/** Frames the scene must draw before a "nothing changed" check means anything. */
const SETTLE_FRAMES = 30;

const quality = (page: Page) => page.evaluate(() => window.__scene?.quality);
const postfx = (page: Page) => page.evaluate(() => window.__scene?.postfx);
const triangles = (page: Page) => page.evaluate(() => window.__scene?.render.triangles ?? 0);
const districts = (page: Page) => page.evaluate(() => window.__scene?.districtsBuilt ?? 0);
const frames = (page: Page) => page.evaluate(() => window.__scene?.frames ?? 0);

/** The dialog rests the frame loop while it is open: close it so the scene draws (and counts) again. */
async function closeSettings(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(settingsDialog(page)).toBeHidden();
}

async function openReady(page: Page, search = "") {
  await page.goto(`/${search}`);
  await page.waitForSelector(READY, { state: "attached", timeout: SCENE_TIMEOUT_MS });
}

function watchGl(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (GL_ERROR.test(message.text())) errors.push(`${message.type()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  return errors;
}

const labelOf = (dialog: Locator, text: string) =>
  dialog.locator("label").filter({ hasText: text });

test.describe("the Kalite setting locks the tier of the scene", () => {
  test.setTimeout(SCENE_TIMEOUT_MS * 2);

  test("Düşük: low stays low, there is no step up and no composer", async ({ page }) => {
    await seedSettings(page, { quality: "low" });
    await openReady(page);

    expect(await quality(page)).toBe("low");
    await page.waitForTimeout(LOCK_HOLD_MS);
    expect(await quality(page)).toBe("low");
    expect(await postfx(page)).toBe(false);
  });

  test("Orta: medium stays medium on a machine that could step up", async ({ page }) => {
    await seedSettings(page, { quality: "medium" });
    await openReady(page);
    await page.waitForTimeout(LOCK_HOLD_MS);
    expect(await quality(page)).toBe("medium");
  });

  test("Yüksek: high with the composer, kept high however slow the machine is", async ({
    page,
  }) => {
    const glErrors = watchGl(page);
    await seedSettings(page, { quality: "high" });
    await openReady(page);

    expect(await quality(page)).toBe("high");
    await expect.poll(() => postfx(page), { timeout: SCENE_TIMEOUT_MS }).toBe(true);
    await page.waitForTimeout(LOCK_HOLD_MS);
    expect(await quality(page)).toBe("high");
    expect(await postfx(page)).toBe(true);
    expect(glErrors).toEqual([]);
  });

  test("Otomatik: the device default start, free to move", async ({ page }) => {
    await seedSettings(page, { quality: "auto" });
    await openReady(page);
    // medium on a desktop; the monitor may already have moved it either way.
    expect(["low", "medium", "high"]).toContain(await quality(page));
  });

  test("the ?quality= URL override wins over the saved setting for the session", async ({
    page,
  }) => {
    await seedSettings(page, { quality: "low" });
    await openReady(page, "?quality=medium");
    expect(await quality(page)).toBe("medium");
  });
});

test.describe("changing the setting while the scene runs", () => {
  test.setTimeout(SCENE_TIMEOUT_MS * 3);

  test("applies at once, rebuilds the world for the tier and logs no GL error", async ({
    page,
  }) => {
    const glErrors = watchGl(page);
    await seedSettings(page, { quality: "medium" });
    await openReady(page);
    await expect.poll(() => triangles(page), { timeout: SCENE_TIMEOUT_MS }).toBeGreaterThan(0);
    const medium = await triangles(page);

    // Counters are read per frame and the dialog rests the loop: change, close, then look.
    let dialog = await openSettings(page);
    await labelOf(dialog, "Düşük").click();
    await expect.poll(() => quality(page)).toBe("low");
    await closeSettings(page);
    // Half the optional vegetation: the rebuilt world has fewer triangles once it has been swapped in.
    await expect.poll(() => triangles(page), { timeout: SCENE_TIMEOUT_MS }).toBeLessThan(medium);
    const low = await triangles(page);

    dialog = await openSettings(page);
    await labelOf(dialog, "Yüksek").click();
    await expect.poll(() => quality(page)).toBe("high");
    await expect.poll(() => postfx(page), { timeout: SCENE_TIMEOUT_MS }).toBe(true);
    await closeSettings(page);
    await expect.poll(() => triangles(page), { timeout: SCENE_TIMEOUT_MS }).toBeGreaterThan(low);

    dialog = await openSettings(page);
    await labelOf(dialog, "Orta").click();
    await expect.poll(() => quality(page)).toBe("medium");
    await expect.poll(() => postfx(page)).toBe(false);
    await closeSettings(page);

    // The scene keeps drawing through all of it.
    const drawn = await frames(page);
    await expect.poll(() => frames(page)).toBeGreaterThan(drawn);
    expect(glErrors).toEqual([]);
  });

  test("keeps the districts on the screen while the new tier's models download", async ({
    page,
  }) => {
    await seedSettings(page, { quality: "low", hints: false });
    await openReady(page);
    const all = OPEN_DISTRICTS.length;
    await expect.poll(() => districts(page), { timeout: SCENE_TIMEOUT_MS }).toBe(all);

    // The models of the new tier are held back until the test lets them through.
    let letThrough = () => {};
    const held = new Promise<void>((resolve) => (letThrough = resolve));
    let asked = 0;
    await page.route("**/*.glb", async (route) => {
      asked += 1;
      await held;
      await route.continue();
    });
    const dialog = await openSettings(page);
    await labelOf(dialog, "Yüksek").click();
    await expect.poll(() => quality(page)).toBe("high");
    await closeSettings(page);
    await expect.poll(() => asked).toBeGreaterThan(0);
    const start = await frames(page);
    await expect
      .poll(() => frames(page), { timeout: SCENE_TIMEOUT_MS })
      .toBeGreaterThan(start + SETTLE_FRAMES);
    expect(await districts(page)).toBe(all);
    const before = await triangles(page);

    letThrough();
    // The world changes over (more of everything is built for "high") and is whole again.
    await expect.poll(() => triangles(page), { timeout: SCENE_TIMEOUT_MS }).toBeGreaterThan(before);
    await expect.poll(() => districts(page), { timeout: SCENE_TIMEOUT_MS }).toBe(all);
  });

  test("a change in the panel replaces the ?quality= override", async ({ page }) => {
    await openReady(page, "?quality=high&fx=off");
    expect(await quality(page)).toBe("high");

    const dialog = await openSettings(page);
    await labelOf(dialog, "Düşük").click();
    await expect.poll(() => quality(page)).toBe("low");
    // With the dialog shut the loop runs again and the guard could move the tier: it must not.
    await closeSettings(page);
    await page.waitForTimeout(LOCK_HOLD_MS);
    expect(await quality(page)).toBe("low");
  });
});

test.describe("the Hareketi azalt setting reaches the scene", () => {
  test.setTimeout(SCENE_TIMEOUT_MS * 2);

  test("the saved setting keeps the composer out even on the high tier", async ({ page }) => {
    await seedSettings(page, { quality: "high", motion: "reduce" });
    await openReady(page);
    const start = await frames(page);
    await expect
      .poll(() => frames(page), { timeout: SCENE_TIMEOUT_MS })
      .toBeGreaterThan(start + SETTLE_FRAMES);
    expect(await quality(page)).toBe("high");
    expect(await postfx(page)).toBe(false);
  });

  test("turning it on and off in the panel unmounts and mounts the composer live", async ({
    page,
  }) => {
    await seedSettings(page, { quality: "high" });
    await openReady(page);
    await expect.poll(() => postfx(page), { timeout: SCENE_TIMEOUT_MS }).toBe(true);

    const dialog = await openSettings(page);
    await labelOf(dialog, "Açık").click();
    await expect.poll(() => postfx(page)).toBe(false);
    await labelOf(dialog, "Sistem").click();
    await expect.poll(() => postfx(page), { timeout: SCENE_TIMEOUT_MS }).toBe(true);
  });
});
