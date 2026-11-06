import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

/**
 * Quality tiers and the post-processing of the high tier (docs/adr/0011): the `?quality=` and
 * `?fx=off` URL switches, and that the lazily loaded post-processing chunk is requested only when
 * the composer will actually run. Runs against the production build.
 */

const SCENE_TIMEOUT_MS = 120_000;
const FRAME_SAMPLE_MS = 600;
const READY = '[data-scene-status="ready"]';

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
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/_next/static/") && pathname.endsWith(".js")) {
      scripts.add(path.posix.basename(pathname));
    }
  });
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      // Chromium's software GL driver talks about itself; that is not our code.
      if (!/GL Driver Message/i.test(message.text())) {
        problems.push(`${message.type()}: ${message.text()}`);
      }
    }
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return { scripts, problems };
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
    const seen = watch(page);
    await openReady(page, "?quality=low");
    await page.waitForLoadState("networkidle");

    expect(await page.evaluate(() => window.__scene?.quality)).toBe("low");
    await expectFramesAdvance(page);
    expect(requestedPostFx(seen.scripts)).toEqual([]);
    expect(seen.problems).toEqual([]);
  });

  test("an invalid ?quality= and ?fx= are ignored: the device default applies", async ({
    page,
  }) => {
    const seen = watch(page);
    await openReady(page, "?quality=ultra&fx=maybe");
    await page.waitForLoadState("networkidle");

    // medium on a desktop, low on a touch device (and the monitor may already have stepped down).
    expect(["low", "medium"]).toContain(await page.evaluate(() => window.__scene?.quality));
    expect(requestedPostFx(seen.scripts)).toEqual([]);
    await expectFramesAdvance(page);
  });

  test("prefers-reduced-motion keeps the composer out even on the high tier", async ({ page }) => {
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
    await expect.poll(() => page.evaluate(() => window.__scene?.frameloop)).toBe("always");
    await expectFramesAdvance(page);
  });
});
