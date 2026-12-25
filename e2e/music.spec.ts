import { expect, test, type Page } from "@playwright/test";

import { MUSIC, MUSIC_TEXT } from "@/config/audio";
import { OPEN_DISTRICTS } from "@/config/districts";

import { SCENE_TIMEOUT_MS } from "./helpers";
import { seedSettings } from "./settingsHelpers";

/**
 * The background music is downloaded on the visitor's first gesture, not before (stage 19,
 * docs/adr/0018). Until that gesture the tests must not run anything in the page: Playwright's
 * evaluations count as a user's activation, which would start the music by themselves. So the page
 * says on the console when it has long been ready (its districts stand).
 */

const SETTLED = "music-spec: settled";

/** Loads the square and waits, without touching the page, until it is ready and then some. */
async function openUntouched(page: Page): Promise<string[]> {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === MUSIC.src) requests.push(request.url());
  });
  await page.addInitScript(
    ([districts, message]) => {
      const timer = setInterval(() => {
        const overlay = document.querySelector('[data-loading-overlay][data-shown="true"]');
        if (overlay !== null || (window.__scene?.districtsBuilt ?? 0) < districts) return;
        clearInterval(timer);
        console.warn(`${message} active=${navigator.userActivation.hasBeenActive}`);
      }, 100);
    },
    [OPEN_DISTRICTS.length, SETTLED] as const,
  );
  const settled = page.waitForEvent("console", {
    predicate: (entry) => entry.text().startsWith(SETTLED),
    timeout: SCENE_TIMEOUT_MS,
  });
  await page.goto("/");
  expect((await settled).text()).toBe(`${SETTLED} active=false`);
  return requests;
}

test.describe("the music's download", () => {
  test.setTimeout(SCENE_TIMEOUT_MS * 2);

  test("is not asked for before a gesture, and is after one", async ({ page }) => {
    await seedSettings(page, { hints: false });
    const requests = await openUntouched(page);
    expect(requests).toEqual([]);
    await page.keyboard.press("Tab");
    await expect.poll(() => requests.length).toBeGreaterThan(0);
  });

  test("is never asked for by a visitor who turned the music off", async ({ page }) => {
    await seedSettings(page, { hints: false, music: false });
    const requests = await openUntouched(page);
    await page.keyboard.press("Tab");
    // A round trip after the gesture: a request made by it would be known by now.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))));
    expect(requests).toEqual([]);
  });

  test("is not asked for when the first gesture turns the music off", async ({ page }) => {
    await seedSettings(page, { hints: false });
    // Found before the gesture, without touching the page: a locator's box is read by the protocol.
    const requests = await openUntouched(page);
    const box = await page.getByRole("button", { name: MUSIC_TEXT.mute }).boundingBox();
    if (!box) throw new Error("the music switch has no box on the screen");
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByRole("button", { name: MUSIC_TEXT.unmute })).toBeVisible();
    // A round trip after the gesture: a request made by it would be known by now.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))));
    expect(requests).toEqual([]);
  });
});
