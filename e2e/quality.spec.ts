import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { isIgnorableGlLog } from "./glLog";
import { seedSettings } from "./settingsHelpers";

/**
 * Quality tiers and the post-processing of the high tier (docs/adr/0011): the `?quality=` and
 * `?fx=off` URL switches, and that the lazily loaded post-processing chunk is requested only when
 * the composer will actually run. Runs against the production build.
 */

const SCENE_TIMEOUT_MS = 120_000;
const FRAME_SAMPLE_MS = 600;
const READY = '[data-scene-status="ready"]';
/**
 * Anything the browser says about a GL error. Chromium reports these as console warnings (for
 * example "GL_INVALID_OPERATION: glDrawArrays: Mismatch between texture format and sampler type"
 * when a light's shadow map is sampled before it was rendered). The software renderer of CI is
 * lenient about some of them and a real GPU is not, so this also guards the real-GPU runs.
 */
const GL_ERROR = /GL_INVALID|WebGL:|GL ERROR/i;
/** After "ready": long enough for the tier changes of the performance monitor to show up. */
const GL_SETTLE_MS = 8000;

interface ChunkReport {
  postfxChunks: { file: string }[];
}

const postfxFiles: string[] = (
  JSON.parse(
    readFileSync(path.join(process.cwd(), ".next", "three-chunks.json"), "utf8"),
  ) as ChunkReport
).postfxChunks.map((chunk) => chunk.file);

/** Names of every JavaScript chunk the page requests, and the console problems it logs. */
function watch(page: Page) {
  const scripts = new Set<string>();
  const problems: string[] = [];
  const glErrors: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/_next/static/") && pathname.endsWith(".js")) {
      scripts.add(path.posix.basename(pathname));
    }
  });
  page.on("console", (message) => {
    // Every console type and the driver lines too: nothing may report a GL error.
    if (GL_ERROR.test(message.text())) glErrors.push(`${message.type()}: ${message.text()}`);
    if (message.type() === "error" || message.type() === "warning") {
      // Software driver chatter and the harmless HLSL warnings of a real GPU (X4122, X4008).
      if (!isIgnorableGlLog(message.text())) {
        problems.push(`${message.type()}: ${message.text()}`);
      }
    }
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return { scripts, problems, glErrors };
}

async function openReady(page: Page, search: string) {
  await page.goto(`/${search}`);
  await page.waitForSelector(READY, { state: "attached", timeout: SCENE_TIMEOUT_MS });
}

async function expectFramesAdvance(page: Page) {
  const before = await page.evaluate(() => window.__scene?.frames ?? 0);
  await page.waitForTimeout(FRAME_SAMPLE_MS);
  expect(await page.evaluate(() => window.__scene?.frames ?? 0)).toBeGreaterThan(before);
}

const requestedPostFx = (scripts: Set<string>) => postfxFiles.filter((file) => scripts.has(file));

test.describe("quality tiers and post-processing", () => {
  test.setTimeout(SCENE_TIMEOUT_MS * 2);

  test("the build lists the post-processing chunk (so the checks below mean something)", () => {
    expect(postfxFiles.length).toBeGreaterThan(0);
  });

  test("?quality=high renders, loads the post-processing chunk and logs nothing", async ({
    page,
  }) => {
    const seen = watch(page);
    await openReady(page, "?quality=high");

    expect(await page.evaluate(() => window.__scene?.quality)).toBe("high");
    // Frames keep coming whether or not the composer is up: on a slow machine the performance
    // monitor may already have stepped the tier down again, which unmounts the composer.
    await expectFramesAdvance(page);
    await expect
      .poll(() => requestedPostFx(seen.scripts), { timeout: SCENE_TIMEOUT_MS })
      .not.toEqual([]);
    expect(await page.evaluate(() => window.__scene?.frameloop)).toBe("always");
    expect(seen.problems).toEqual([]);
  });

  test("?quality=high: the composer renders, and stepping down removes it without stopping frames", async ({
    page,
  }) => {
    const seen = watch(page);
    await openReady(page, "?quality=high");

    await expect
      .poll(() => page.evaluate(() => window.__scene?.postfx), { timeout: SCENE_TIMEOUT_MS })
      .toBe(true);
    await expectFramesAdvance(page);

    // The software renderer of CI cannot hold 48 fps, so the monitor steps down by itself; a fast
    // GPU never does, and then there is nothing to see here.
    const stepped = await expect
      .poll(() => page.evaluate(() => window.__scene?.quality), { timeout: 45_000 })
      .not.toBe("high")
      .then(
        () => true,
        () => false,
      );
    if (stepped) {
      await expect.poll(() => page.evaluate(() => window.__scene?.postfx)).toBe(false);
      await expectFramesAdvance(page);
    }
    expect(seen.problems).toEqual([]);
  });

  test("?quality=high&fx=off renders without post-processing and never requests its chunk", async ({
    page,
  }) => {
    // The music streams on for minutes: with it the network never comes to rest.
    await seedSettings(page, { music: false });
    const seen = watch(page);
    await openReady(page, "?quality=high&fx=off");
    await page.waitForLoadState("networkidle");

    expect(await page.evaluate(() => window.__scene?.quality)).toBe("high");
    expect(await page.evaluate(() => window.__scene?.postfx)).toBe(false);
    await expectFramesAdvance(page);
    expect(requestedPostFx(seen.scripts)).toEqual([]);
    expect(seen.problems).toEqual([]);
  });

  test("?quality=medium does not request the post-processing chunk", async ({ page }) => {
    // The music streams on for minutes: with it the network never comes to rest.
    await seedSettings(page, { music: false });
    const seen = watch(page);
    await openReady(page, "?quality=medium");
    await page.waitForLoadState("networkidle");

    expect(await page.evaluate(() => window.__scene?.quality)).toBe("medium");
    expect(await page.evaluate(() => window.__scene?.postfx)).toBe(false);
    await expectFramesAdvance(page);
    expect(requestedPostFx(seen.scripts)).toEqual([]);
    expect(seen.problems).toEqual([]);
  });

  test("?quality=low renders and does not request the post-processing chunk", async ({ page }) => {
    // The music streams on for minutes: with it the network never comes to rest.
    await seedSettings(page, { music: false });
    const seen = watch(page);
    await openReady(page, "?quality=low");
    await page.waitForLoadState("networkidle");

    expect(await page.evaluate(() => window.__scene?.quality)).toBe("low");
    await expectFramesAdvance(page);
    expect(requestedPostFx(seen.scripts)).toEqual([]);
    expect(seen.problems).toEqual([]);
  });

  // The default URL steps the tier up by itself (medium to high), which replaces the light and its
  // shadow map: the frame in between used to draw every lit material with an empty shadow texture.
  for (const search of [
    "",
    "?quality=low",
    "?quality=medium",
    "?quality=high",
    "?quality=high&fx=off",
  ]) {
    test(`/${search} reports no GL errors`, async ({ page }) => {
      const seen = watch(page);
      await openReady(page, search);
      await page.waitForTimeout(GL_SETTLE_MS);
      await expectFramesAdvance(page);
      expect(seen.glErrors).toEqual([]);
    });
  }

  test("an invalid ?quality= and ?fx= are ignored: the device default applies", async ({
    page,
  }) => {
    // The music streams on for minutes: with it the network never comes to rest.
    await seedSettings(page, { music: false });
    const seen = watch(page);
    await openReady(page, "?quality=ultra&fx=maybe");
    await page.waitForLoadState("networkidle");

    // medium on a desktop, low on a touch device (and the monitor may already have stepped down).
    expect(["low", "medium"]).toContain(await page.evaluate(() => window.__scene?.quality));
    expect(requestedPostFx(seen.scripts)).toEqual([]);
    await expectFramesAdvance(page);
  });

  test("prefers-reduced-motion keeps the composer out even on the high tier", async ({ page }) => {
    // The music streams on for minutes: with it the network never comes to rest.
    await seedSettings(page, { music: false });
    const seen = watch(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openReady(page, "?quality=high");
    await page.waitForLoadState("networkidle");

    expect(await page.evaluate(() => window.__scene?.postfx)).toBe(false);
    expect(requestedPostFx(seen.scripts)).toEqual([]);
    await expectFramesAdvance(page);
    expect(seen.problems).toEqual([]);
  });

  test("a lost and restored WebGL context resumes rendering with the composer mounted", async ({
    page,
  }) => {
    await openReady(page, "?quality=high");
    await expect
      .poll(() => page.evaluate(() => window.__scene?.postfx), { timeout: SCENE_TIMEOUT_MS })
      .toBe(true);

    await page.locator("canvas").evaluate((canvas) => {
      const extension = (canvas as HTMLCanvasElement)
        .getContext("webgl2")
        ?.getExtension("WEBGL_lose_context");
      extension?.loseContext();
      setTimeout(() => extension?.restoreContext(), 300);
    });
    await expect.poll(() => page.evaluate(() => window.__scene?.contextLosses)).toBe(1);
    // A restored context compiles every program again (the occlusion pass and the environment
    // included): on a software GPU that takes a while.
    await expect
      .poll(() => page.evaluate(() => window.__scene?.frameloop), { timeout: SCENE_TIMEOUT_MS })
      .toBe("always");
    await expectFramesAdvance(page);
  });
});
