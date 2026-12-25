import { expect, test, type Locator, type Page } from "@playwright/test";

import { MUSIC_TEXT } from "@/config/audio";
import { BALLOON_TEXT } from "@/config/lunapark/balloonRules";
import { OPEN_DISTRICTS } from "@/config/districts";
import { SETTINGS_TEXT } from "@/config/settings";

import { ROOM_TEXT } from "@/config/interiorRooms";
import { ROUTES } from "@/config/routes";

import { SCENE_TIMEOUT_MS, WALK_TIMEOUT_MS, bar, openSquare, scene } from "./helpers";
import { INTERIOR_PATHS, seedSettings } from "./settingsHelpers";

/**
 * Tight screens (stage 20): text at twice its size on a phone, and a window 320 px wide. Nothing
 * may leave the screen or lie over another control, and in the balloon game the panel falls to one
 * line, the rest behind a button.
 */

type Viewport = { width: number; height: number };

/** Text at twice its size, the layout as it is (WCAG 1.4.4). */
const DOUBLE_TEXT = "html { font-size: 200% !important; }";
const SIDEWAYS_LARGE: Viewport = { width: 844, height: 390 };
const SIDEWAYS: readonly Viewport[] = [SIDEWAYS_LARGE, { width: 667, height: 375 }];
const UPRIGHT: Viewport = { width: 390, height: 844 };
const NARROW: Viewport = { width: 320, height: 568 };
/** Two boxes may share this much (a rounding of their edges) without counting as overlapping. */
const TOUCHING_PX = 1;

// The entries of the bar itself, not those of the list that "Bölgeler" opens.
const barEntries = (page: Page) =>
  bar(page).locator("ul:not([aria-label]) > li > a, ul:not([aria-label]) > li > button");
const toolsButton = (page: Page) => page.getByRole("button", { name: "Aletler" });
const panel = (page: Page) => page.locator("[data-balloon-game]");
const detailsButton = (page: Page) => page.getByRole("button", { name: BALLOON_TEXT.details });

/** The controls of the balloon game and around it, which must not lie on each other. */
function gameControls(page: Page): Locator[] {
  return [
    panel(page),
    toolsButton(page),
    page.getByRole("button", { name: BALLOON_TEXT.leaveLabel }),
    page.getByRole("button", { name: MUSIC_TEXT.mute }),
    page.getByRole("button", { name: SETTINGS_TEXT.openLabel }),
  ];
}

async function expectOnScreenAndApart(controls: readonly Locator[]): Promise<void> {
  const boxes: { x: number; y: number; width: number; height: number }[] = [];
  for (const control of controls) {
    await expect(control).toBeInViewport({ ratio: 1 });
    const box = await control.boundingBox();
    if (!box) throw new Error("the control has no box on the screen");
    boxes.push(box);
  }
  boxes.forEach((a, index) => {
    for (const b of boxes.slice(index + 1)) {
      const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      expect(Math.min(across, down)).toBeLessThanOrEqual(TOUCHING_PX);
    }
  });
}

/** The balloons whose middle has something of the page over it. */
async function coveredBalloons(page: Page): Promise<number[]> {
  const balloons = await scene(page, (probe) => probe.life.balloonScreen);
  // Not published yet: not a pass (the caller polls).
  if (balloons.length === 0) return [-1];
  return page.evaluate(
    (points) =>
      points.flatMap(({ x, y }, index) =>
        document.elementFromPoint(x, y) instanceof HTMLCanvasElement ? [] : [index],
      ),
    balloons,
  );
}

/** Opens the square at `viewport` with the text at `doubled` size. */
async function open(page: Page, viewport: Viewport, doubled: boolean): Promise<void> {
  await openSquare(page, viewport);
  await expect
    .poll(() => scene(page, (probe) => probe.districtsBuilt), { timeout: SCENE_TIMEOUT_MS })
    .toBeGreaterThanOrEqual(OPEN_DISTRICTS.length);
  if (doubled) await page.addStyleTag({ content: DOUBLE_TEXT });
}

async function openBalloonGame(page: Page): Promise<void> {
  await bar(page).getByRole("button", { name: "Bölgeler" }).click();
  await bar(page).locator('[data-district="lunapark"]').click();
  await expect
    .poll(() => scene(page, (probe) => probe.player.district), { timeout: WALK_TIMEOUT_MS })
    .toBe("lunapark");
  await expect
    .poll(() => scene(page, (probe) => probe.player.moving), { timeout: WALK_TIMEOUT_MS })
    .toBe(false);
  await toolsButton(page).click();
  await page.locator('[data-usable="balloon"]').click();
  await expect
    .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
    .toBe("playing");
  await expect(panel(page)).toBeVisible();
}

test.describe("tight screens", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 2);

  for (const viewport of [...SIDEWAYS, UPRIGHT]) {
    const size = `${viewport.width}x${viewport.height}`;

    test(`at 200% text on ${size} the bar's entries stay apart, icons only`, async ({ page }) => {
      await seedSettings(page, { hints: false, motion: "reduce" });
      await open(page, viewport, true);
      const entries = await barEntries(page).all();
      await expectOnScreenAndApart(entries);
      // The labels are for screen readers only now; the names are kept.
      for (const entry of entries) await expect(entry).toHaveAccessibleName(/\S/);
    });

    test(`at 200% text on ${size} the balloon game's controls stay on screen and apart`, async ({
      page,
    }) => {
      await seedSettings(page, { hints: false, motion: "reduce" });
      await open(page, viewport, true);
      await openBalloonGame(page);
      await expectOnScreenAndApart(gameControls(page));

      const details = detailsButton(page);
      await expect(details).toHaveAttribute("aria-expanded", "false");
      await expect(page.getByRole("checkbox", { name: BALLOON_TEXT.untimed })).toBeHidden();
      await details.focus();
      await page.keyboard.press("Enter");
      await expect(details).toHaveAttribute("aria-expanded", "true");
      await expect(page.getByRole("checkbox", { name: BALLOON_TEXT.untimed })).toBeVisible();
      await expect(panel(page)).toBeInViewport({ ratio: 1 });
      // Escape closes the details and stays in the game.
      await page.keyboard.press("Escape");
      await expect(details).toHaveAttribute("aria-expanded", "false");
      await expect(details).toBeFocused();
      await expect(panel(page)).toBeVisible();
    });
  }

  // On the smaller sideways phone (667 x 375) the panel and the bar still hide some of them: the
  // balloons are played with the keyboard there.
  for (const viewport of [UPRIGHT, SIDEWAYS_LARGE]) {
    const size = `${viewport.width}x${viewport.height}`;
    test(`at 200% text on ${size} no balloon is covered`, async ({ page }) => {
      await seedSettings(page, { hints: false, motion: "reduce" });
      await open(page, viewport, true);
      await openBalloonGame(page);
      await expect.poll(() => coveredBalloons(page), { timeout: WALK_TIMEOUT_MS }).toEqual([]);
    });
  }

  test("at 320 px the bar's entries stay apart and no balloon is covered", async ({ page }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await open(page, NARROW, false);
    await expectOnScreenAndApart(await barEntries(page).all());
    await openBalloonGame(page);
    await expect.poll(() => coveredBalloons(page), { timeout: WALK_TIMEOUT_MS }).toEqual([]);
    await expectOnScreenAndApart(gameControls(page));
  });
});

test.describe("tight screens, the interior pages", () => {
  const menuLinks = (page: Page) =>
    page.getByRole("navigation", { name: "Sayfalar" }).getByRole("link");
  /** The menu's five links: four pages and the way back. */
  const MENU_LINKS = 5;

  for (const viewport of [UPRIGHT, NARROW, SIDEWAYS_LARGE]) {
    const size = `${viewport.width}x${viewport.height}`;
    test(`at 200% text on ${size} the whole menu is on the screen`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(ROUTES.credits);
      await page.addStyleTag({ content: DOUBLE_TEXT });
      await expect(menuLinks(page)).toHaveCount(MENU_LINKS);
      const links = await menuLinks(page).all();
      await expectOnScreenAndApart(links);
      for (const link of links) await expect(link).toHaveAccessibleName(/\S/);
    });
  }

  test("at the usual text size the menu keeps its words, down to 320 px", async ({ page }) => {
    await page.setViewportSize(NARROW);
    await page.goto(ROUTES.credits);
    await expectOnScreenAndApart(await menuLinks(page).all());
    await expect(menuLinks(page).first().locator("span")).toBeInViewport({ ratio: 1 });
    await expect(menuLinks(page).last().getByText("Meydan", { exact: true })).toBeVisible();
  });

  for (const path of [...INTERIOR_PATHS, ROUTES.credits]) {
    test(`at 200% text ${path} does not run off the side of a phone`, async ({ page }) => {
      await page.setViewportSize(UPRIGHT);
      await page.goto(path);
      await page.addStyleTag({ content: DOUBLE_TEXT });
      await expect
        .poll(() =>
          page.evaluate(() => {
            const root = document.documentElement;
            return root.scrollWidth - root.clientWidth;
          }),
        )
        .toBeLessThanOrEqual(TOUCHING_PX);
    });
  }

  for (const viewport of [UPRIGHT, SIDEWAYS_LARGE]) {
    const size = `${viewport.width}x${viewport.height}`;
    test(`at 200% text on ${size} the room's toolbar stays below the sound and settings`, async ({
      page,
    }) => {
      test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);
      await seedSettings(page, { hints: false, motion: "reduce" });
      await page.setViewportSize(viewport);
      await page.goto(ROUTES.cv);
      await page.getByRole("button", { name: ROOM_TEXT.walkRoom }).click();
      const toolbar = page.getByTestId("room-toolbar");
      await expect(toolbar).toHaveAttribute("data-room-mode", "exploring", {
        timeout: SCENE_TIMEOUT_MS,
      });
      await page.addStyleTag({ content: DOUBLE_TEXT });
      await expectOnScreenAndApart([
        toolbar,
        page.getByRole("button", { name: MUSIC_TEXT.mute }),
        page.getByRole("button", { name: SETTINGS_TEXT.openLabel }),
      ]);
      // What does not fit is reached by scrolling the toolbar.
      const last = toolbar.getByRole("button", { name: ROOM_TEXT.pageView });
      await last.focus();
      await expect(last).toBeInViewport({ ratio: 1 });
    });
  }
});
