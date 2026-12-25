import { readFileSync } from "node:fs";
import path from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

import { seedSettings } from "./settingsHelpers";

/**
 * Stage 0C proof (docs/PLAN.md section 3.4, docs/adr/0002): the 3D scene is a separate chunk that
 * is requested only on "/", never by an interior page (not even through link prefetching), and the
 * canvas survives navigation. Runs against the production build.
 *
 * The scene's chunks are found without guessing names: the JavaScript requested on "/" with WebGL
 * available, minus the JavaScript requested on "/" when WebGL is missing (the scene is then never
 * loaded), is exactly the scene's closure (three, react-three-fiber, drei, the scene code).
 */

const INTERIOR_PATHS = [
  "/cv",
  "/hakkimda",
  "/paylasimlar",
  "/paylasimlar/sitemiz-yayinda",
  "/iletisim",
  "/gizlilik",
] as const;

const READY = '[data-scene-status="ready"]';
const SCENE_TIMEOUT_MS = 120_000;
const PREFETCH_WAIT_MS = 5_000;
const CONTEXT_GIVE_UP_WAIT_MS = 6_000;
const FRAME_SAMPLE_MS = 600;

interface ThreeChunkReport {
  chunks: { file: string }[];
}

const threeFiles: string[] = (
  JSON.parse(
    readFileSync(path.join(process.cwd(), ".next", "three-chunks.json"), "utf8"),
  ) as ThreeChunkReport
).chunks.map((chunk) => chunk.file);

/** Records the names of every JavaScript chunk and every router (RSC) request of a page. */
function recordRequests(page: Page) {
  const scripts = new Set<string>();
  const rsc: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/_next/static/") && url.pathname.endsWith(".js")) {
      scripts.add(path.posix.basename(url.pathname));
    }
    if (url.searchParams.has("_rsc")) rsc.push(`${url.pathname}${url.search}`);
  });
  return { scripts, rsc };
}

async function waitForScene(page: Page) {
  await page.waitForSelector(READY, { state: "attached", timeout: SCENE_TIMEOUT_MS });
}

declare global {
  interface Window {
    /** Test-only: the lose-context extension, kept because a lost context will not hand it out again. */
    __loseContext?: WEBGL_lose_context | null;
  }
}

async function loseContext(page: Page) {
  await page.locator("canvas").evaluate((canvas) => {
    const extension = (canvas as HTMLCanvasElement)
      .getContext("webgl2")
      ?.getExtension("WEBGL_lose_context");
    window.__loseContext = extension ?? null;
    extension?.loseContext();
  });
}

/**
 * Console messages that count as a problem. Chromium's "GL Driver Message" lines come from the
 * software GL driver of headless runs (not from our code) and are ignored.
 */
function isRealProblem(problem: string): boolean {
  return !/unsafe-eval|Content Security Policy|GL Driver Message/i.test(problem);
}

async function frames(page: Page): Promise<number> {
  return page.evaluate(() => window.__scene?.frames ?? -1);
}

async function pageWithoutWebGL(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      ...args: unknown[]
    ) {
      if (kind === "webgl2" || kind === "webgl") return null;
      return original.apply(this, [kind, ...args] as never) as never;
    } as typeof original;
  });
  return { context, page };
}

/** Chunk names that only exist because the scene loaded. */
async function sceneClosure(browser: Browser, baseURL: string): Promise<Set<string>> {
  // The music streams on for minutes: with it the network never comes to rest.
  const withoutWebGL = await pageWithoutWebGL(browser);
  const without = recordRequests(withoutWebGL.page);
  await seedSettings(withoutWebGL.page, { music: false });
  await withoutWebGL.page.goto(`${baseURL}/`);
  await expect(
    withoutWebGL.page.getByRole("region", { name: "3D meydan bu tarayıcıda açılamadı" }),
  ).toBeVisible();
  await withoutWebGL.page.waitForLoadState("networkidle");
  await withoutWebGL.context.close();

  const context = await browser.newContext();
  const page = await context.newPage();
  const withScene = recordRequests(page);
  await seedSettings(page, { music: false });
  await page.goto(`${baseURL}/`);
  await waitForScene(page);
  await page.waitForLoadState("networkidle");
  await context.close();

  return new Set([...withScene.scripts].filter((chunk) => !without.scripts.has(chunk)));
}

test.describe("the 3D scene stays out of the interior pages", () => {
  test.setTimeout(SCENE_TIMEOUT_MS * 2);
  test.describe.configure({ mode: "serial" });

  let closure: Set<string>;

  test.beforeAll(async ({ browser }, testInfo) => {
    test.setTimeout(SCENE_TIMEOUT_MS * 3);
    closure = await sceneClosure(browser, String(testInfo.project.use.baseURL));
  });

  test("the scene closure includes the three.js chunk (so the checks below mean something)", () => {
    expect(closure.size).toBeGreaterThan(0);
    for (const file of threeFiles) expect(closure.has(file)).toBe(true);
  });

  for (const route of INTERIOR_PATHS) {
    test(`${route} opened directly requests no scene chunk and has no canvas`, async ({
      page,
      request,
    }) => {
      // The music streams on for minutes: with it the network never comes to rest.
      await seedSettings(page, { music: false });
      const seen = recordRequests(page);

      await page.goto(route);
      await page.waitForLoadState("networkidle");

      expect([...seen.scripts].filter((chunk) => closure.has(chunk))).toEqual([]);
      await expect(page.locator("canvas")).toHaveCount(0);
      expect(await page.evaluate(() => window.__scene)).toBeUndefined();

      // The delivered HTML does not reference the scene either (no preload/prefetch/script tag).
      const html = await (await request.get(route)).text();
      for (const chunk of closure) expect(html).not.toContain(chunk);
      expect(html).not.toContain("<canvas");
    });

    test(`${route}: showing, hovering and scrolling the menu and links never prefetches the scene`, async ({
      page,
    }, testInfo) => {
      // The music streams on for minutes: with it the network never comes to rest.
      await seedSettings(page, { music: false });
      await page.setViewportSize({ width: 1440, height: 900 });
      const seen = recordRequests(page);
      await page.goto(route);

      for (const link of await page
        .getByRole("navigation", { name: "Sayfalar" })
        .getByRole("link")
        .all()) {
        await link.hover();
      }
      await page.mouse.wheel(0, 2000);
      await page.waitForTimeout(PREFETCH_WAIT_MS);
      await page.waitForLoadState("networkidle");

      expect([...seen.scripts].filter((chunk) => closure.has(chunk))).toEqual([]);
      // For the report (docs/spikes/0001): what the router did prefetch.
      testInfo.annotations.push({
        type: "prefetch-requests",
        description: `${seen.rsc.length} router requests, ${seen.scripts.size} script chunks`,
      });
    });
  }

  test("from an interior page, the link to the square is not prefetched but works", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const seen = recordRequests(page);
    await page.goto("/cv");
    await page.waitForTimeout(PREFETCH_WAIT_MS);

    const squareRouterRequests = seen.rsc.filter((request) => request.startsWith("/?"));
    expect(squareRouterRequests).toEqual([]);
    await expect(page.getByRole("link", { name: "Meydana Dön" })).toHaveAttribute("href", "/");
  });
});

test.describe("the persistent canvas on '/'", () => {
  test.setTimeout(SCENE_TIMEOUT_MS * 2);

  test("opened directly: the chunk loads, WebGL2 works and frames are drawn", async ({ page }) => {
    const seen = recordRequests(page);
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") {
        problems.push(`${message.type()}: ${message.text()}`);
      }
    });

    await page.goto("/");
    await waitForScene(page);

    await expect(page.locator("canvas")).toHaveCount(1);
    expect(
      await page
        .locator("canvas")
        .evaluate((canvas) => (canvas as HTMLCanvasElement).getContext("webgl2") !== null),
    ).toBe(true);
    const first = await frames(page);
    await page.waitForTimeout(FRAME_SAMPLE_MS);
    expect(await frames(page)).toBeGreaterThan(first);
    expect(await page.evaluate(() => window.__scene?.frameloop)).toBe("always");
    for (const file of threeFiles) expect(seen.scripts.has(file)).toBe(true);
    // The loading announcement is emptied once the scene is ready (the region itself stays mounted).
    // No status region says anything (the district's loading line is one too, stage 19).
    await expect(page.getByRole("status").filter({ hasText: /\S/ })).toHaveCount(0);
    expect(problems.filter(isRealProblem)).toEqual([]);
  });

  test("the canvas is decorative: hidden from assistive technology, not focusable, no axe violations", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForScene(page);

    await expect(page.locator(READY)).toHaveAttribute("aria-hidden", "true");
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "İçeriğe geç" })).toBeFocused();
  });

  test("from an interior page to the square: the chunk loads only then", async ({ page }) => {
    // The music streams on for minutes: with it the network never comes to rest.
    await seedSettings(page, { music: false });
    const seen = recordRequests(page);
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") {
        problems.push(`${message.type()}: ${message.text()}`);
      }
    });
    await page.goto("/cv");
    await page.waitForLoadState("networkidle");
    for (const file of threeFiles) expect(seen.scripts.has(file)).toBe(false);

    await page.getByRole("link", { name: "Meydana Dön" }).click();
    await expect(page).toHaveURL(/\/$/);
    await waitForScene(page);

    for (const file of threeFiles) expect(seen.scripts.has(file)).toBe(true);
    expect(problems.filter(isRealProblem)).toEqual([]);
  });

  test("square -> interior -> square keeps the same canvas, pauses while away and resumes", async ({
    page,
  }) => {
    await page.goto("/cv");
    await page.getByRole("link", { name: "Meydana Dön" }).click();
    await waitForScene(page);
    await page.locator("canvas").evaluate((canvas) => {
      canvas.dataset.identity = "first-canvas";
    });

    await page.goBack();
    await expect(page).toHaveURL(/\/cv$/);
    await expect(page.locator(READY)).toHaveAttribute("data-scene-active", "false");
    expect(await page.evaluate(() => window.__scene?.frameloop)).toBe("never");
    const paused = await frames(page);
    await page.waitForTimeout(FRAME_SAMPLE_MS);
    expect(await frames(page)).toBe(paused);

    await page.goForward();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("canvas")).toHaveCount(1);
    await expect(page.locator("canvas")).toHaveAttribute("data-identity", "first-canvas");
    await expect(page.locator(READY)).toHaveAttribute("data-scene-active", "true");
    await expect.poll(() => frames(page)).toBeGreaterThan(paused);
    expect(await page.evaluate(() => window.__scene?.contextLosses)).toBe(0);
  });

  test("the hidden scene does not cover or capture the interior page", async ({ page }) => {
    await page.goto("/cv");
    await page.getByRole("link", { name: "Meydana Dön" }).click();
    await waitForScene(page);
    await page.goBack();
    await expect(page).toHaveURL(/\/cv$/);

    const container = page.locator(READY);
    await expect(container).toHaveCSS("visibility", "hidden");
    await expect(container).toHaveCSS("pointer-events", "none");
    await expect(page.getByRole("heading", { level: 1, name: "CV" })).toBeVisible();
    await page.getByRole("link", { name: "Paylaşımlar", exact: true }).click();
    await expect(page).toHaveURL(/\/paylasimlar$/);
  });

  test("a hidden browser tab pauses rendering", async ({ page }) => {
    await page.goto("/");
    await waitForScene(page);

    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "hidden",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(() => page.evaluate(() => window.__scene?.frameloop)).toBe("never");

    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(() => page.evaluate(() => window.__scene?.frameloop)).toBe("always");
  });

  test("a lost WebGL context pauses the scene and a restore resumes it", async ({ page }) => {
    await page.goto("/");
    await waitForScene(page);

    await loseContext(page);
    await expect.poll(() => page.evaluate(() => window.__scene?.contextLosses)).toBe(1);
    await expect.poll(() => page.evaluate(() => window.__scene?.frameloop)).toBe("never");

    await page.evaluate(() => window.__loseContext?.restoreContext());
    await expect.poll(() => page.evaluate(() => window.__scene?.frameloop)).toBe("always");
    const resumed = await frames(page);
    await expect.poll(() => frames(page)).toBeGreaterThan(resumed);
  });

  test("a context that never comes back switches to the 2D menu", async ({ page }) => {
    await page.goto("/");
    await waitForScene(page);

    await loseContext(page);
    await page.waitForTimeout(CONTEXT_GIVE_UP_WAIT_MS);

    await expect(
      page.getByRole("region", { name: "3D meydan bu tarayıcıda açılamadı" }),
    ).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Sayfalar" }).getByRole("link")).toHaveCount(
      5,
    );
  });

  test("without WebGL2 the page shows the 2D menu and never downloads the scene", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await pageWithoutWebGL(browser);
    // The music streams on for minutes: with it the network never comes to rest.
    await seedSettings(page, { music: false });
    const seen = recordRequests(page);

    await page.goto(`${baseURL}/`);
    await expect(
      page.getByRole("region", { name: "3D meydan bu tarayıcıda açılamadı" }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");

    for (const file of threeFiles) expect(seen.scripts.has(file)).toBe(false);
    await expect(page.locator("canvas")).toHaveCount(0);
    await context.close();
  });
});
