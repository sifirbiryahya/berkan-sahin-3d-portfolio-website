import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import {
  AXE_TAGS,
  DESKTOP,
  INTERIOR_PATHS,
  PHONE,
  TABLET,
  openSettings,
  seedSettings,
} from "./settingsHelpers";

/**
 * Stage 9 accessibility scans with the full tag set (WCAG 2.0, 2.1 and 2.2, A and AA), in the
 * states that matter: every page at desktop and phone size, the settings dialog open, simple
 * mode, and the square while it loads and when it is ready. (The older scans in smoke, contact and
 * three-isolation run without tags; this file is the stricter one.)
 */

const SCENE_TIMEOUT_MS = 120_000;

async function scan(page: Page) {
  return new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
}

const SIZES = [
  { name: "desktop", ...DESKTOP },
  { name: "tablet", ...TABLET },
  { name: "phone", ...PHONE },
] as const;

for (const size of SIZES) {
  test.describe(`axe at ${size.name} size`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
    });

    for (const path of INTERIOR_PATHS) {
      test(`${path} has no violations`, async ({ page }) => {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

        expect((await scan(page)).violations).toEqual([]);
      });
    }

    test("the settings dialog (open) has no violations", async ({ page }) => {
      await page.goto("/cv");
      await openSettings(page);

      expect((await scan(page)).violations).toEqual([]);
    });

    test("the square in simple mode has no violations", async ({ page }) => {
      await seedSettings(page, { mode: "simple" });
      await page.goto("/");
      await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();

      expect((await scan(page)).violations).toEqual([]);
    });

    test("the square in simple mode with the settings dialog open has no violations", async ({
      page,
    }) => {
      await seedSettings(page, { mode: "simple" });
      await page.goto("/");
      await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();
      await openSettings(page);

      expect((await scan(page)).violations).toEqual([]);
    });
  });
}

test.describe("axe on the 3D square", () => {
  test.setTimeout(SCENE_TIMEOUT_MS * 2);

  test("while it loads (the loading screen is up)", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.getByTestId("loading-overlay")).toHaveAttribute("data-shown", "true");

    expect((await scan(page)).violations).toEqual([]);
  });

  test("when it is ready, on a desktop and on a phone", async ({ page }) => {
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      await page.goto("/");
      await page.waitForSelector('[data-scene-status="ready"]', {
        state: "attached",
        timeout: SCENE_TIMEOUT_MS,
      });

      expect((await scan(page)).violations).toEqual([]);
    }
  });

  test("when it is ready and the settings dialog is open", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/");
    await page.waitForSelector('[data-scene-status="ready"]', {
      state: "attached",
      timeout: SCENE_TIMEOUT_MS,
    });
    await openSettings(page);

    expect((await scan(page)).violations).toEqual([]);
  });
});

test.describe("text alternatives and landmarks of the square", () => {
  test("the canvas stays decorative and the square has a labelled text alternative", async ({
    page,
  }) => {
    await seedSettings(page, { mode: "simple" });
    await page.goto("/");
    await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();

    const region = page.getByRole("region", { name: "Meydan" });
    // Simple mode: the text does not talk about a 3D scene that is not there.
    await expect(region).toContainText("sayfalarına bu bölümdeki menüden ulaşabilirsiniz");
    await expect(region).not.toContainText("3D");
    await expect(page.locator("canvas")).toHaveCount(0);
  });

  test("the square has exactly one main landmark and one h1", async ({ page }) => {
    await seedSettings(page, { mode: "simple" });
    await page.goto("/");
    await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();

    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  });
});

test.describe("focus rings on the three kinds of surface", () => {
  /** WCAG 1.4.11: the ring is at least 2px wide and not transparent. */
  async function ringOf(page: Page, selector: string) {
    await page.locator(selector).first().focus();
    return page
      .locator(selector)
      .first()
      .evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          width: parseFloat(style.outlineWidth),
          style: style.outlineStyle,
          color: style.outlineColor,
        };
      });
  }

  test("on glass (the settings gear), on parchment (the contact field) and over an image (a card link)", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/iletisim");

    const glass = await ringOf(page, 'button[aria-label="Ayarlar"]');
    expect(glass.style).toBe("solid");
    expect(glass.width).toBeGreaterThanOrEqual(2);

    const parchment = await ringOf(page, '[data-surface="parchment"] input');
    expect(parchment.style).toBe("solid");
    expect(parchment.width).toBeGreaterThanOrEqual(2);
    // The dark ink ring, not the amber one (amber is ~1.7:1 on cream).
    expect(parchment.color).not.toBe(glass.color);

    await page.goto("/cv");
    const overImage = await ringOf(page, 'nav[aria-label="Sayfalar"] a');
    expect(overImage.style).toBe("solid");
    expect(overImage.width).toBeGreaterThanOrEqual(2);
  });
});
