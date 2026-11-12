import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { INTERIOR_ROOMS, ROOM_TEXT } from "@/config/interiorRooms";
import type { HouseId } from "@/config/routes";

import {
  SCENE_TIMEOUT_MS,
  SEQUENCE_TIMEOUT_MS,
  WALK_TIMEOUT_MS,
  barEntry,
  expectBackOnSquare,
  expectEntered,
  openSquare,
  scene,
} from "./helpers";

/**
 * The walkable rooms of the other three houses (docs/adr/0013, 0014, 0015) against the production
 * build: the door leads into the room of every house, the posts room shows a feed on its wall and
 * the contact room opens its form as a dialog. The CV room's own walking is in room.spec.ts.
 */

const ROOM_IDS = ["about", "posts", "contact"] as const satisfies readonly HouseId[];

/** The address of each house's 2D page, for direct visits. */
const PAGE_HREF = {
  about: "/hakkimda",
  posts: "/paylasimlar",
  contact: "/iletisim",
} as const satisfies Record<(typeof ROOM_IDS)[number], string>;

/** The page's heading, which is the house's name. */
const PAGE_HEADING = {
  about: "Hakkımda",
  posts: "Paylaşımlar",
  contact: "İletişim",
} as const satisfies Record<(typeof ROOM_IDS)[number], string>;

/** The posts, newest first (the same list posts.spec.ts checks on the page). */
const POST_TITLES = [
  "Yeni Bir Başlangıç",
  "Doğa ve İnsan",
  "Teknoloji ve Gelecek",
  "Dağların Ardındaki Ufuk",
  "Kitap, Kahve ve Yavaş Akşamlar",
  "Gün Batımında Düşünceler",
] as const;
const [NEWEST_TITLE, SECOND_TITLE] = POST_TITLES;

/** How many Tab presses the focus trap is put through (more than the dialog has stops). */
const TAB_PRESSES = 14;

const toolbar = (page: Page) => page.getByTestId("room-toolbar");
const sceneHost = (page: Page) => page.locator("[data-scene-status]");

function roomOf(id: HouseId) {
  const room = INTERIOR_ROOMS[id];
  if (room === undefined) throw new Error(`the ${id} house has a walkable room`);
  return room;
}

/** From the square through the door of `id` into its room, ready for commands. */
async function enterRoom(page: Page, id: HouseId): Promise<void> {
  await openSquare(page);
  await barEntry(page, id).click();
  await expectEntered(page, id);
  await expect(sceneHost(page)).toHaveAttribute("data-scene-view", "room");
  await expect(toolbar(page)).toHaveAttribute("data-room-mode", "exploring", {
    timeout: WALK_TIMEOUT_MS,
  });
}

/** Is the focus inside the element? */
async function focusIsInside(page: Page, selector: string): Promise<boolean> {
  return page.evaluate(
    (css) => document.querySelector(css)?.contains(document.activeElement) ?? false,
    selector,
  );
}

test.describe("every house opens its room", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  for (const id of ROOM_IDS) {
    const room = roomOf(id);

    test(`${room.label}: in through the door, the room and its announcement, and out again`, async ({
      page,
    }) => {
      await enterRoom(page, id);

      await expect(page.getByRole("heading", { level: 1 })).toHaveText(room.label);
      await expect(page.getByTestId("interior-content")).toBeHidden();
      await expect(toolbar(page)).toBeVisible();
      await expect(page.getByTestId("room-announcer")).toHaveText(
        `${room.label} ${room.text.entered}`,
      );
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(await scene(page, (probe) => probe.view)).toBe("room");
      expect(await scene(page, (probe) => probe.frameloop)).toBe("always");

      await page.getByRole("button", { name: ROOM_TEXT.leave }).click();
      await expectBackOnSquare(page, id);
      expect(await scene(page, (probe) => probe.view)).toBe("square");
      await expect(toolbar(page)).toHaveCount(0);
    });

    test(`${room.label}: a direct visit is the 2D page, with no canvas until the room is asked for`, async ({
      page,
    }) => {
      await page.goto(PAGE_HREF[id]);

      await expect(page.getByRole("heading", { level: 1, name: PAGE_HEADING[id] })).toBeVisible();
      await expect(page.getByTestId("interior-content")).toBeVisible();
      await expect(toolbar(page)).toHaveCount(0);
      await expect(page.locator("canvas")).toHaveCount(0);

      await page.getByRole("button", { name: ROOM_TEXT.walkRoom }).click();
      await expect(toolbar(page)).toHaveAttribute("data-room-mode", "exploring", {
        timeout: SCENE_TIMEOUT_MS,
      });
      await expect(page).toHaveURL(new RegExp(`${PAGE_HREF[id]}$`));
      await expect(sceneHost(page)).toHaveAttribute("data-scene-view", "room");
      await expect(page.getByTestId("interior-content")).toBeHidden();

      // The page is one button away again.
      await page.getByRole("button", { name: ROOM_TEXT.pageView }).click();
      await expect(toolbar(page)).toHaveCount(0);
      await expect(page.getByTestId("interior-content")).toBeVisible();
    });
  }
});

test.describe("the posts room: a feed on the wall", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  const openLink = (page: Page, title: string) =>
    page.getByRole("link", { name: ROOM_TEXT.feed.open(title) });

  /** The posts room with the feed laid out: the link to the newest post is there. */
  async function enterPostsRoom(page: Page): Promise<void> {
    await enterRoom(page, "posts");
    await expect(openLink(page, NEWEST_TITLE)).toBeVisible({ timeout: SCENE_TIMEOUT_MS });
  }

  test("Page Down and the 'next' button step through the posts and announce each one", async ({
    page,
  }) => {
    await enterPostsRoom(page);
    await expect(openLink(page, SECOND_TITLE)).toHaveCount(0);

    await page.keyboard.press("PageDown");
    await expect(openLink(page, SECOND_TITLE)).toBeVisible({ timeout: SEQUENCE_TIMEOUT_MS });
    await expect(openLink(page, NEWEST_TITLE)).toHaveCount(0);
    await expect(page.getByTestId("room-announcer")).toHaveText(
      ROOM_TEXT.announce.feedItem(2, POST_TITLES.length, SECOND_TITLE),
      { timeout: SEQUENCE_TIMEOUT_MS },
    );

    await page.keyboard.press("PageUp");
    await expect(openLink(page, NEWEST_TITLE)).toBeVisible({ timeout: SEQUENCE_TIMEOUT_MS });
    await expect(page.getByTestId("room-announcer")).toHaveText(
      ROOM_TEXT.announce.feedItem(1, POST_TITLES.length, NEWEST_TITLE),
      { timeout: SEQUENCE_TIMEOUT_MS },
    );

    await page.getByRole("button", { name: ROOM_TEXT.feed.next }).click();
    await expect(openLink(page, SECOND_TITLE)).toBeVisible({ timeout: SEQUENCE_TIMEOUT_MS });
    await expect(page.getByTestId("room-announcer")).toHaveText(
      ROOM_TEXT.announce.feedItem(2, POST_TITLES.length, SECOND_TITLE),
      { timeout: SEQUENCE_TIMEOUT_MS },
    );

    await page.getByRole("button", { name: ROOM_TEXT.feed.previous }).click();
    await expect(openLink(page, NEWEST_TITLE)).toBeVisible({ timeout: SEQUENCE_TIMEOUT_MS });
  });

  test("the link opens the selected post as its page: the room is gone", async ({ page }) => {
    await enterPostsRoom(page);
    await page.keyboard.press("PageDown");
    const link = openLink(page, SECOND_TITLE);
    await expect(link).toBeVisible({ timeout: SEQUENCE_TIMEOUT_MS });
    const href = await link.getAttribute("href");
    expect(href).toMatch(/^\/paylasimlar\/[^/]+$/);

    await link.click();

    await expect(page).toHaveURL(new RegExp(`${href}$`), { timeout: WALK_TIMEOUT_MS });
    await expect(page.locator("#post-title")).toBeVisible({ timeout: SEQUENCE_TIMEOUT_MS });
    await expect(page.locator("#post-title")).toHaveText(SECOND_TITLE);
    // A post is a page, not a room: no toolbar, and no way to walk it.
    await expect(toolbar(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: ROOM_TEXT.walkRoom })).toHaveCount(0);
    await expect(page.getByTestId("interior-content")).toBeVisible();
    await expect(sceneHost(page)).toHaveAttribute("data-scene-view", "hidden");
  });

  test("has no axe violations in the room", async ({ page }) => {
    await enterPostsRoom(page);

    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
});

test.describe("the contact room: the form as a dialog over the room", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  const room = roomOf("contact");
  const panel = room.panel;
  if (panel === null) throw new Error("the contact room has a dialog");

  const openButton = (page: Page) => page.getByRole("button", { name: panel.openLabel });
  const dialog = (page: Page) => page.getByRole("dialog");

  test("'Mesaj yaz' opens it: focus inside, Tab stays inside, Escape closes it and gives the focus back", async ({
    page,
  }) => {
    await enterRoom(page, "contact");
    await expect(dialog(page)).toHaveCount(0);

    await openButton(page).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page)).toHaveAttribute("aria-modal", "true");
    await expect.poll(() => focusIsInside(page, '[role="dialog"]')).toBe(true);
    await expect(page.getByRole("button", { name: panel.closeLabel })).toBeVisible();

    // Behind the dialog: the menu and the toolbar cannot be reached.
    expect(
      await page.evaluate(
        () => document.querySelector<HTMLElement>("header[data-modal-inert]")?.inert,
      ),
    ).toBe(true);
    expect(
      await page.evaluate(
        () =>
          document
            .querySelector('[data-testid="room-toolbar"]')
            ?.closest<HTMLElement>("[data-modal-inert]")?.inert,
      ),
    ).toBe(true);

    for (let press = 0; press < TAB_PRESSES; press += 1) {
      await page.keyboard.press("Tab");
      expect(await focusIsInside(page, '[role="dialog"]'), `Tab press ${press + 1}`).toBe(true);
    }
    for (let press = 0; press < TAB_PRESSES; press += 1) {
      await page.keyboard.press("Shift+Tab");
      expect(await focusIsInside(page, '[role="dialog"]'), `Shift+Tab press ${press + 1}`).toBe(
        true,
      );
    }

    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(openButton(page)).toBeFocused();
    await expect(toolbar(page)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.querySelector<HTMLElement>("header[data-modal-inert]")?.inert,
      ),
    ).toBe(false);
    // Still in the room, at the same address.
    await expect(page).toHaveURL(/\/iletisim$/);
    await expect(sceneHost(page)).toHaveAttribute("data-scene-view", "room");
  });

  test("the close button closes it and the focus returns to 'Mesaj yaz'", async ({ page }) => {
    await enterRoom(page, "contact");

    await openButton(page).click();
    await expect(dialog(page)).toBeVisible();
    await page.getByRole("button", { name: panel.closeLabel }).click();

    await expect(dialog(page)).toHaveCount(0);
    await expect(openButton(page)).toBeFocused();
  });

  test("has no axe violations with the dialog open", async ({ page }) => {
    await enterRoom(page, "contact");
    await openButton(page).click();
    await expect(dialog(page)).toBeVisible();

    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
});
