import { expect, test } from "@playwright/test";
import sharp from "sharp";

import { MUSIC_TEXT } from "@/config/audio";

import { isIgnorableGlLog } from "./glLog";
import { seedSettings } from "./settingsHelpers";

const SCENE_TIMEOUT_MS = 120_000;
const WALK_TIMEOUT_MS = 90_000;
const FRAME_SAMPLE_MS = 600;
const SAMPLE_SIZE = 64;
const MIN_DISTINCT_COLOURS = 20;
const SIZES = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "phone", width: 390, height: 844 },
] as const;

test.describe("the town square scene", () => {
  test.setTimeout(SCENE_TIMEOUT_MS * 2);

  for (const size of SIZES) {
    test(`fills the ${size.name} viewport, renders frames and logs nothing`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      const problems: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error" || message.type() === "warning") {
          problems.push(`${message.type()}: ${message.text()}`);
        }
      });
      page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));

      await page.goto("/");
      await page.waitForSelector('[data-scene-status="ready"]', {
        state: "attached",
        timeout: SCENE_TIMEOUT_MS,
      });

      const box = await page.locator("canvas").boundingBox();
      expect(Math.round(box?.width ?? 0)).toBe(size.width);
      expect(Math.round(box?.height ?? 0)).toBe(size.height);

      const before = await page.evaluate(() => window.__scene?.frames ?? 0);
      await page.waitForTimeout(FRAME_SAMPLE_MS);
      expect(await page.evaluate(() => window.__scene?.frames ?? 0)).toBeGreaterThan(before);

      // The canvas actually drew something: a screenshot of it has many different colours.
      const picture = await page.locator("canvas").screenshot();
      const { data } = await sharp(picture)
        .resize(SAMPLE_SIZE, SAMPLE_SIZE, { fit: "fill" })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const colours = new Set<string>();
      for (let i = 0; i < data.length; i += 3) {
        colours.add(`${(data[i] ?? 0) >> 4}-${(data[i + 1] ?? 0) >> 4}-${(data[i + 2] ?? 0) >> 4}`);
      }
      expect(colours.size).toBeGreaterThan(MIN_DISTINCT_COLOURS);

      expect(problems.filter((problem) => !isIgnorableGlLog(problem))).toEqual([]);
    });
  }

  test("the menu and the plaques reach every interior page by keyboard while the 3D scene runs", async ({
    page,
  }) => {
    test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);
    await page.goto("/");
    await page.waitForSelector('[data-scene-status="ready"]', {
      state: "attached",
      timeout: SCENE_TIMEOUT_MS,
    });

    const menu = page.getByRole("navigation", { name: "Sayfalar" });
    await expect(menu.getByRole("link")).toHaveCount(5);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "İçeriğe geç" })).toBeFocused();
    // Then the second skip link, the music switch and the gear (docs/adr/0012, docs/adr/0018), the
    // plaques above the houses and the bar.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "3D meydanı atla → menüye geç" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: MUSIC_TEXT.mute })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Ayarlar" })).toBeFocused();
    // The plaques are in the order of the picture, west to east.
    for (const name of ["CV", "Hakkımda", "Paylaşımlar", "İletişim"]) {
      await page.keyboard.press("Tab");
      await expect(page.locator(`a[data-house-label][aria-label^="${name}"]`)).toBeFocused();
    }
    for (const name of ["Ana Sayfa", "Hakkımda", "CV", "Paylaşımlar", "İletişim"]) {
      await page.keyboard.press("Tab");
      await expect(menu.getByRole("link", { name: new RegExp(`^${name}`) })).toBeFocused();
    }

    // Enter on the bar walks the character to the door and in: the page opens on its own.
    await menu.getByRole("link", { name: /^CV/ }).press("Enter");
    await expect(page).toHaveURL(/\/cv$/, { timeout: WALK_TIMEOUT_MS });
    await expect(page.getByRole("heading", { level: 1, name: "CV" })).toBeVisible();
  });

  test("the page behind the loading screen is inert while it shows and free afterwards", async ({
    page,
  }) => {
    // Record, on every animation frame of the load, whether the page was inert while the scene
    // said "loading".
    await page.addInitScript(() => {
      const seen = { inertWhileLoading: false };
      (window as unknown as { __inertSeen: typeof seen }).__inertSeen = seen;
      const tick = () => {
        const status = document
          .querySelector("[data-scene-status]")
          ?.getAttribute("data-scene-status");
        if (status === "loading" && document.getElementById("sayfa-icerigi")?.inert) {
          seen.inertWhileLoading = true;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.goto("/");
    await page.waitForSelector('[data-scene-status="ready"]', {
      state: "attached",
      timeout: SCENE_TIMEOUT_MS,
    });

    expect(
      await page.evaluate(
        () =>
          (window as unknown as { __inertSeen: { inertWhileLoading: boolean } }).__inertSeen
            .inertWhileLoading,
      ),
    ).toBe(true);
    await expect
      .poll(() => page.evaluate(() => document.getElementById("sayfa-icerigi")?.inert))
      .toBe(false);
    // Free again for real: the skip link is the first stop of the keyboard.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "İçeriğe geç" })).toBeFocused();
  });

  test("each texture is downloaded once (the preload and the loader share one request)", async ({
    page,
  }) => {
    // The music streams on for minutes: with it the network never comes to rest.
    await seedSettings(page, { music: false });
    const requested: string[] = [];
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith("/textures/")) requested.push(pathname);
    });

    await page.goto("/");
    await page.waitForSelector('[data-scene-status="ready"]', {
      state: "attached",
      timeout: SCENE_TIMEOUT_MS,
    });
    await page.waitForLoadState("networkidle");

    expect(requested.length).toBeGreaterThan(0);
    expect(new Set(requested).size).toBe(requested.length);
  });

  test("the heading stays readable above the scene", async ({ page }) => {
    await page.goto("/");

    // The heading is shown once the loading screen has gone.
    await expect(page.getByRole("heading", { level: 1, name: "Berkan Şahin" })).toBeVisible({
      timeout: SCENE_TIMEOUT_MS,
    });
    await expect(page.getByText("Kişisel Web Sitesi")).toBeVisible();
  });
});
