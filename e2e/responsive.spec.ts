import { expect, test, type Locator, type Page } from "@playwright/test";

import { CHARACTER } from "@/config/character";
import { HOUSES } from "@/config/routes";
import { SQUARE_MENU_ID } from "@/config/settings";

import { SCENE_TIMEOUT_MS, WALK_TIMEOUT_MS, openSquare, scene } from "./helpers";
import {
  DESKTOP,
  INTERIOR_PATHS,
  PHONE,
  SIDEBAR_MIN_WIDTH_PX,
  TABLET,
  gearButton,
  hasHorizontalScroll,
  openSettings,
  seedSettings,
} from "./settingsHelpers";

/**
 * Stage 9 responsive checks of the 2D side at 360x800, 768x1024 and 1440x900: no sideways scroll,
 * the bottom bar never covers the focused control, panels stay inside the screen. The square is
 * checked in simple mode (no 3D scene, so nothing depends on a renderer); how the 3D square frames
 * the houses is a different package's concern and is not asserted here.
 */

const VIEWPORTS = [
  { name: "phone 360x800", ...PHONE },
  { name: "tablet 768x1024", ...TABLET },
  { name: "desktop 1440x900", ...DESKTOP },
] as const;

/** Sub-pixel rounding of boxes (a box 0.4px past the edge is not an overflow). */
const TOLERANCE_PX = 1;
/** A focused control must stay at least this far above the bar (WCAG 2.4.11, FOCUS_CLEARANCE_PX). */
const FOCUS_CLEARANCE_PX = 8;
const MAX_TAB_STOPS = 60;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function box(locator: Locator): Promise<Box> {
  const result = await locator.boundingBox();
  if (!result) throw new Error("element has no box");
  return result;
}

function barOf(page: Page): Locator {
  return page.locator("header").filter({ has: page.getByRole("navigation", { name: "Sayfalar" }) });
}

/** Tabs through the page and checks that no focused control sits under the fixed bottom bar. */
async function expectFocusClearOfBar(page: Page, viewportWidth: number): Promise<void> {
  if (viewportWidth >= SIDEBAR_MIN_WIDTH_PX) return;
  const barTop = (await box(barOf(page))).y;
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  for (let stop = 0; stop < MAX_TAB_STOPS; stop += 1) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const element = document.activeElement;
      if (!element || element === document.body) return null;
      const rect = element.getBoundingClientRect();
      return {
        bottom: rect.bottom,
        inBar: element.closest("header") !== null,
        tag: element.tagName,
      };
    });
    if (info === null) break;
    // Custom elements are the framework's own (the development overlay), not page controls.
    if (info.inBar || info.tag.includes("-")) continue;
    expect(
      info.bottom,
      `a focused ${info.tag} is covered by the bottom bar (bottom ${info.bottom}, bar top ${barTop})`,
    ).toBeLessThanOrEqual(barTop - FOCUS_CLEARANCE_PX + TOLERANCE_PX);
  }
}

/** Every visible direct block of the main landmark stays inside the viewport width. */
async function expectPanelsInside(page: Page, viewportWidth: number): Promise<void> {
  const offenders = await page.evaluate(
    ({ width, tolerance }) => {
      const found: string[] = [];
      const candidates = document.querySelectorAll<HTMLElement>(
        "main section, main article, main form, main header, main figure, main nav, main ul, main li",
      );
      for (const element of candidates) {
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (element.closest("[inert], [hidden]") !== null) continue;
        // The polaroid is tilted on purpose and may stick out by a few pixels of rotation.
        if (element.closest("figure") !== null) continue;
        if (rect.left < -tolerance || rect.right > width + tolerance) {
          found.push(
            `${element.tagName.toLowerCase()} ${Math.round(rect.left)}..${Math.round(rect.right)}`,
          );
        }
      }
      return found;
    },
    { width: viewportWidth, tolerance: TOLERANCE_PX },
  );
  expect(offenders, "panels that leave the screen").toEqual([]);
}

for (const viewport of VIEWPORTS) {
  test.describe(`interior pages at ${viewport.name}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
    });

    for (const path of INTERIOR_PATHS) {
      test(`${path}: no sideways scroll, panels inside, gear and menu in place`, async ({
        page,
      }) => {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

        expect(await hasHorizontalScroll(page), "horizontal scroll").toBe(false);
        await expectPanelsInside(page, viewport.width);

        // The gear is fully on screen in the top right corner.
        const gear = await box(gearButton(page));
        expect(gear.x + gear.width).toBeLessThanOrEqual(viewport.width + TOLERANCE_PX);
        expect(gear.x + gear.width).toBeGreaterThan(viewport.width - 80);
        expect(gear.y).toBeGreaterThanOrEqual(0);
        expect(gear.y).toBeLessThan(80);

        // Below lg the gear floats over the top of the page: the content starts under it, never behind it.
        if (viewport.width < SIDEBAR_MIN_WIDTH_PX) {
          const firstPanel = await box(page.locator("main > div > div.relative > *").first());
          expect(firstPanel.y, "the first block starts below the gear").toBeGreaterThanOrEqual(
            gear.y + gear.height,
          );
        }

        // Below lg the menu is a bar along the bottom edge, from lg a sidebar on the left.
        const bar = await box(barOf(page));
        if (viewport.width >= SIDEBAR_MIN_WIDTH_PX) {
          expect(bar.x).toBeLessThanOrEqual(TOLERANCE_PX);
          expect(bar.height).toBeGreaterThan(viewport.height - 2);
        } else {
          expect(bar.y + bar.height).toBeGreaterThanOrEqual(viewport.height - TOLERANCE_PX);
          expect(bar.width).toBeGreaterThanOrEqual(viewport.width - TOLERANCE_PX);
        }
      });
    }

    test("the bottom bar does not cover a focused control (contact form, long page)", async ({
      page,
    }) => {
      await page.goto("/iletisim");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

      await expectFocusClearOfBar(page, viewport.width);
    });

    test("the bottom bar does not cover the last content of a long page", async ({ page }) => {
      await page.goto("/paylasimlar/yeni-bir-baslangic");
      await page.keyboard.press("End");
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

      if (viewport.width < SIDEBAR_MIN_WIDTH_PX) {
        const lastLink = page.locator("main a").last();
        const barTop = (await box(barOf(page))).y;
        expect((await box(lastLink)).y + (await box(lastLink)).height).toBeLessThanOrEqual(barTop);
      }
      expect(await hasHorizontalScroll(page)).toBe(false);
    });

    test("the settings dialog fits the screen and can be used at this size", async ({ page }) => {
      await page.goto("/cv");
      const dialog = await openSettings(page);

      const panel = await box(dialog);
      expect(panel.x).toBeGreaterThanOrEqual(-TOLERANCE_PX);
      expect(panel.x + panel.width).toBeLessThanOrEqual(viewport.width + TOLERANCE_PX);
      expect(panel.y).toBeGreaterThanOrEqual(-TOLERANCE_PX);
      expect(panel.y + panel.height).toBeLessThanOrEqual(viewport.height + TOLERANCE_PX);
      // The last control is reachable (the panel scrolls inside itself when the screen is short).
      const lastSwitch = dialog.getByRole("switch", { name: "Kontrol ipuçları" });
      await lastSwitch.scrollIntoViewIfNeeded();
      await expect(lastSwitch).toBeVisible();
      expect(await hasHorizontalScroll(page)).toBe(false);
    });
  });

  test.describe(`square in simple mode at ${viewport.name}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await seedSettings(page, { mode: "simple" });
    });

    test("no sideways scroll, the gear does not touch the brand panel, the cards fit", async ({
      page,
    }) => {
      await page.goto("/");
      await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();

      expect(await hasHorizontalScroll(page)).toBe(false);
      await expectPanelsInside(page, viewport.width);

      const gear = await box(gearButton(page));
      const brand = await box(page.locator("main > header > div"));
      const overlapX = gear.x < brand.x + brand.width && gear.x + gear.width > brand.x;
      const overlapY = gear.y < brand.y + brand.height && gear.y + gear.height > brand.y;
      expect(overlapX && overlapY, "the gear overlaps the brand panel").toBe(false);

      const links = page.getByRole("navigation", { name: "Sayfalar" }).getByRole("link");
      await expect(links).toHaveCount(5);
      for (const link of await links.all()) {
        const rect = await box(link);
        expect(rect.x).toBeGreaterThanOrEqual(-TOLERANCE_PX);
        expect(rect.x + rect.width).toBeLessThanOrEqual(viewport.width + TOLERANCE_PX);
      }
    });

    test("every card is reachable by scrolling (the page is not clipped)", async ({ page }) => {
      await page.goto("/");
      const last = page.getByRole("navigation", { name: "Sayfalar" }).getByRole("link").last();

      await last.scrollIntoViewIfNeeded();

      await expect(last).toBeInViewport();
    });
  });
}

/**
 * The 3D square (stage 9, docs/adr/0012): at every size of the brief all four houses and their
 * labels are inside the viewport, the labels touch neither each other nor the heading panel, the
 * gear or the bar, and the character is marked when it is small.
 */
const SQUARE_SIZES = [
  { name: "phone 360x800", width: 360, height: 800 },
  { name: "tablet 768x1024", width: 768, height: 1024 },
  { name: "laptop 1440x900", width: 1440, height: 900 },
  { name: "16:9 1280x720", width: 1280, height: 720 },
] as const;

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function overlap(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

async function rectOf(locator: Locator): Promise<Rect> {
  const found = await box(locator);
  return {
    left: found.x,
    top: found.y,
    right: found.x + found.width,
    bottom: found.y + found.height,
  };
}

for (const size of SQUARE_SIZES) {
  test.describe(`the 3D square at ${size.name}`, () => {
    test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);

    test("four houses and four labels in frame, labels clear of everything", async ({ page }) => {
      await openSquare(page, size);
      const houses = await scene(page, (probe) => probe.houseScreen);

      for (const house of HOUSES) {
        const at = houses[house.id];
        expect(at.visible, `${house.id} is in front of the camera`).toBe(true);
        expect(at.left, `${house.id} left`).toBeGreaterThanOrEqual(0);
        expect(at.top, `${house.id} top`).toBeGreaterThanOrEqual(0);
        expect(at.right, `${house.id} right`).toBeLessThanOrEqual(size.width);
        expect(at.bottom, `${house.id} bottom`).toBeLessThanOrEqual(size.height);
      }

      const labels: { id: string; rect: Rect }[] = [];
      for (const house of HOUSES) {
        const label = page.locator(`a[data-house-label="${house.id}"]`);
        await expect(label).toBeVisible();
        const rect = await rectOf(label);
        expect(rect.left, `${house.id} label left`).toBeGreaterThanOrEqual(0);
        expect(rect.top, `${house.id} label top`).toBeGreaterThanOrEqual(0);
        expect(rect.right, `${house.id} label right`).toBeLessThanOrEqual(size.width + 1);
        expect(rect.bottom, `${house.id} label bottom`).toBeLessThanOrEqual(size.height);
        labels.push({ id: house.id, rect });
      }

      for (const [index, first] of labels.entries()) {
        for (const second of labels.slice(index + 1)) {
          expect(
            overlap(first.rect, second.rect),
            `labels ${first.id} and ${second.id} overlap`,
          ).toBe(false);
        }
        const covered: [string, Locator][] = [
          ["the heading panel", page.locator("main > header > *")],
          ["the gear", gearButton(page)],
          ["the bar", page.locator(`#${SQUARE_MENU_ID} > *`)],
        ];
        for (const [name, locator] of covered) {
          expect(overlap(first.rect, await rectOf(locator)), `${first.id} covers ${name}`).toBe(
            false,
          );
        }
      }
    });

    test("the character is marked exactly when it is small", async ({ page }) => {
      await openSquare(page, size);
      const character = await scene(page, (probe) => probe.characterScreen);
      expect(character.beacon).toBe(character.heightPx < CHARACTER.beacon.showBelowPx);
    });
  });
}

test.describe("the character on a laptop screen", () => {
  test.setTimeout(SCENE_TIMEOUT_MS);
  test.skip(({ isMobile }) => isMobile, "laptop only");

  test("is about a tenth of the screen height (and not marked by the beacon)", async ({ page }) => {
    await openSquare(page, { width: 1440, height: 900 });
    const character = await scene(page, (probe) => probe.characterScreen);
    expect(character.heightPx / 900).toBeGreaterThan(0.09);
    expect(character.beacon).toBe(false);
  });
});

test.describe("the viewport meta", () => {
  test("covers the notch (viewport-fit=cover) and does not lock zooming", async ({ page }) => {
    await page.goto("/cv");

    const content = await page.locator('meta[name="viewport"]').getAttribute("content");

    expect(content).toContain("viewport-fit=cover");
    expect(content).not.toMatch(/maximum-scale|user-scalable/);
  });
});
