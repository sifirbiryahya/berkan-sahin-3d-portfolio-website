import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { INTERIOR_ROOMS, ROOM_TEXT } from "@/config/interiorRooms";
import { ROOM_SHELL } from "@/config/rooms";

import {
  SCENE_TIMEOUT_MS,
  SEQUENCE_TIMEOUT_MS,
  WALK_TIMEOUT_MS,
  barEntry,
  collectProblems,
  expectBackOnSquare,
  expectEntered,
  isRealProblem,
  openSquare,
  scene,
} from "./helpers";

/**
 * The walkable interior of the CV house (docs/adr/0013), against the production build: in through
 * the door, around the room by click and by keyboard, the panel in front of the projection screen,
 * and out again; plus what must not change (a direct visit is the 2D page, the other houses open
 * as pages).
 */

const room = INTERIOR_ROOMS.cv;
if (room === undefined) throw new Error("the CV house has a walkable room");
const screenSpec = room.screen;
if (screenSpec === null) throw new Error("the CV room has a projection screen");

/** How near a walk has to end to where it was sent. */
const ARRIVE_TOLERANCE_M = 0.6;
const ROUND_TRIPS = 2;
/** The camera counts as at rest when a sample point moved less than this between two looks. */
const SETTLED_PX = 0.5;
const SETTLE_POLL_MS = 600;

const toolbar = (page: Page) => page.getByTestId("room-toolbar");
const sceneHost = (page: Page) => page.locator("[data-scene-status]");

async function expectRoomMode(page: Page, mode: string): Promise<void> {
  await expect(toolbar(page)).toHaveAttribute("data-room-mode", mode, {
    timeout: WALK_TIMEOUT_MS,
  });
}

async function expectZone(page: Page, zone: string): Promise<void> {
  await expect(toolbar(page)).toHaveAttribute("data-room-zone", zone, {
    timeout: WALK_TIMEOUT_MS,
  });
}

/** From the square through the CV door into the room, ready for commands. */
async function enterRoom(page: Page): Promise<void> {
  await openSquare(page);
  await barEntry(page, "cv").click();
  await expectEntered(page, "cv");
  await expect(sceneHost(page)).toHaveAttribute("data-scene-view", "room");
  // The character walks in from the threshold; then the room waits for commands.
  await expect
    .poll(() => scene(page, (probe) => probe.player.moving), { timeout: WALK_TIMEOUT_MS })
    .toBe(false);
  await expectRoomMode(page, "exploring");
}

/**
 * Where a sample point of the room is on the screen once the camera has come to rest (it moves in
 * to read the projection screen and back out again, so a point read too early is stale).
 */
async function settledSample(
  page: Page,
  name: "floor" | "exit" | "screen",
): Promise<{ x: number; y: number }> {
  let last = await scene(page, (probe) => probe.roomScreen[name]);
  await expect
    .poll(
      async () => {
        const now = await scene(page, (probe) => probe.roomScreen[name]);
        const still = now.visible && Math.hypot(now.x - last.x, now.y - last.y) < SETTLED_PX;
        last = now;
        return still;
      },
      { timeout: WALK_TIMEOUT_MS, intervals: [SETTLE_POLL_MS] },
    )
    .toBe(true);
  return { x: last.x, y: last.y };
}

async function distanceTo(page: Page, point: { x: number; z: number }): Promise<number> {
  const player = await scene(page, (probe) => probe.player);
  return Math.hypot(player.x - point.x, player.z - point.z);
}

test.describe("the walkable CV room", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  test("the door leads into the room: the same canvas, the character inside, the page set aside", async ({
    page,
  }) => {
    const problems = collectProblems(page);
    await enterRoom(page);

    // The room, not the page: one heading, the page's content and backdrop hidden, the toolbar up.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(room.label);
    await expect(page.getByTestId("interior-content")).toBeHidden();
    await expect(toolbar(page)).toBeVisible();
    await expect(sceneHost(page)).toHaveAttribute("data-scene-active", "true");

    // The scene really draws the room, and the character stands where it walked in to.
    expect(await scene(page, (probe) => probe.view)).toBe("room");
    expect(await scene(page, (probe) => probe.frameloop)).toBe("always");
    const before = await scene(page, (probe) => probe.frames);
    await expect
      .poll(() => scene(page, (probe) => probe.frames), { timeout: SEQUENCE_TIMEOUT_MS })
      .toBeGreaterThan(before);
    expect(await distanceTo(page, room.spawn)).toBeLessThan(ARRIVE_TOLERANCE_M);
    const player = await scene(page, (probe) => probe.player);
    expect(Math.abs(player.x)).toBeLessThan(ROOM_SHELL.width / 2);
    expect(Math.abs(player.z)).toBeLessThan(ROOM_SHELL.depth / 2);

    expect(problems.filter(isRealProblem)).toEqual([]);
  });

  test("a click on the floor walks there, and a click on the screen walks up to it", async ({
    page,
  }) => {
    await enterRoom(page);

    const floor = await scene(page, (probe) => probe.roomScreen.floor);
    expect(floor.visible).toBe(true);
    await page.mouse.click(floor.x, floor.y);
    await expect
      .poll(() => distanceTo(page, room.sample), { timeout: WALK_TIMEOUT_MS })
      .toBeLessThan(ARRIVE_TOLERANCE_M);
    expect(await scene(page, (probe) => probe.player.moves)).toBeGreaterThan(0);

    const onWall = await scene(page, (probe) => probe.roomScreen.screen);
    expect(onWall.visible).toBe(true);
    await page.mouse.click(onWall.x, onWall.y);
    await expectZone(page, "screen");
    expect(await distanceTo(page, screenSpec.approach)).toBeLessThan(ARRIVE_TOLERANCE_M);
    await expect(page.getByTestId("room-announcer")).toHaveText(ROOM_TEXT.announce.atScreen);

    // In front of it the camera comes round to read the screen; another click on it opens the panel.
    const upClose = await settledSample(page, "screen");
    await page.mouse.click(upClose.x, upClose.y);
    await expect(page.getByRole("dialog", { name: "CV" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // "Odaya dön" walks back into the room, and the camera lets go of the screen.
    await page.getByRole("button", { name: ROOM_TEXT.stepBack }).click();
    await expectZone(page, "");
    await expect
      .poll(() => distanceTo(page, room.spawn), { timeout: WALK_TIMEOUT_MS })
      .toBeLessThan(ARRIVE_TOLERANCE_M);
    await expect(page.getByRole("button", { name: ROOM_TEXT.goToScreen })).toBeVisible();
  });

  test("with the keyboard alone: to the screen, the panel, back, and out to the square", async ({
    page,
  }) => {
    await enterRoom(page);

    const screenButton = page.getByRole("button", { name: ROOM_TEXT.goToScreen });
    await screenButton.focus();
    await page.keyboard.press("Enter");
    await expectZone(page, "screen");

    // The same button now opens the panel, and the focus never left it.
    const openButton = page.getByRole("button", { name: room.openPanelLabel });
    await expect(openButton).toBeFocused();
    await page.keyboard.press("Enter");

    const dialog = page.getByRole("dialog", { name: "CV" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toBeFocused();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("CV");
    await expect(dialog.getByText("Tersan Shipyard")).toBeVisible();
    // The scene rests behind the dialog.
    await expect
      .poll(() => scene(page, (probe) => probe.frameloop), { timeout: SEQUENCE_TIMEOUT_MS })
      .toBe("never");

    // Tab stays inside the dialog: from its last control it comes round to its first.
    await dialog.getByRole("link", { name: "CV'yi İndir" }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: ROOM_TEXT.closePanel })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(openButton).toBeFocused();
    await expect
      .poll(() => scene(page, (probe) => probe.frameloop), { timeout: SEQUENCE_TIMEOUT_MS })
      .toBe("always");

    await page.getByRole("button", { name: ROOM_TEXT.leave }).focus();
    await page.keyboard.press("Enter");
    await expectBackOnSquare(page, "cv");
    expect(await scene(page, (probe) => probe.view)).toBe("square");
  });

  test("has no axe violations, as the room and with the panel open", async ({ page }) => {
    await enterRoom(page);

    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: ROOM_TEXT.goToScreen }).click();
    await expectZone(page, "screen");
    await page.getByRole("button", { name: room.openPanelLabel }).click();
    await expect(page.getByRole("dialog", { name: "CV" })).toBeVisible();

    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });

  test("the page view is one button away, and so is the room", async ({ page }) => {
    await enterRoom(page);

    await page.getByRole("button", { name: ROOM_TEXT.pageView }).click();
    await expect(page.getByRole("heading", { level: 1, name: "CV" })).toBeVisible();
    await expect(toolbar(page)).toHaveCount(0);
    await expect(sceneHost(page)).toHaveAttribute("data-scene-view", "hidden");
    await expect
      .poll(() => scene(page, (probe) => probe.frameloop), { timeout: SEQUENCE_TIMEOUT_MS })
      .toBe("never");

    await page.getByRole("button", { name: ROOM_TEXT.walkRoom }).click();
    await expectRoomMode(page, "exploring");
    await expect(sceneHost(page)).toHaveAttribute("data-scene-view", "room");
  });

  test("the browser's back button leaves the room for the square", async ({ page }) => {
    await enterRoom(page);

    await page.goBack();

    await expectBackOnSquare(page, "cv");
    await expect(toolbar(page)).toHaveCount(0);
    expect(await scene(page, (probe) => probe.view)).toBe("square");
  });

  test("going in and out again leaves nothing behind", async ({ page }) => {
    test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * ROUND_TRIPS * 3);
    const problems = collectProblems(page);
    await enterRoom(page);
    await page.getByRole("button", { name: ROOM_TEXT.leave }).click();
    await expectBackOnSquare(page, "cv");
    // What the renderer holds once the square is back (the counters are sampled now and then).
    const settled = async () => {
      const before = await scene(page, (probe) => probe.frames);
      await expect
        .poll(() => scene(page, (probe) => probe.frames), { timeout: SCENE_TIMEOUT_MS })
        .toBeGreaterThan(before + 60);
      return scene(page, (probe) => probe.render);
    };
    const first = await settled();

    for (let trip = 0; trip < ROUND_TRIPS; trip += 1) {
      await barEntry(page, "cv").click();
      await expectEntered(page, "cv");
      await expectRoomMode(page, "exploring");
      await page.getByRole("button", { name: ROOM_TEXT.leave }).click();
      await expectBackOnSquare(page, "cv");
    }
    const last = await settled();

    expect(last.geometries).toBeLessThanOrEqual(first.geometries);
    expect(last.textures).toBeLessThanOrEqual(first.textures);
    expect(await page.locator("canvas").count()).toBe(1);
    expect(problems.filter(isRealProblem)).toEqual([]);
  });
});

test.describe("the walkable room under reduced motion", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 2);

  test("the character is placed, not walked: on arrival and by the toolbar", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openSquare(page);
    await barEntry(page, "cv").click();
    await expectEntered(page, "cv");
    await expectRoomMode(page, "exploring");

    // Placed on the spawn point: no walk in from the threshold.
    expect(await distanceTo(page, room.spawn)).toBeLessThan(ARRIVE_TOLERANCE_M);
    expect(await scene(page, (probe) => probe.player.moving)).toBe(false);

    await page.getByRole("button", { name: ROOM_TEXT.goToScreen }).click();
    await expectZone(page, "screen");
    expect(await distanceTo(page, screenSpec.approach)).toBeLessThan(ARRIVE_TOLERANCE_M);
  });
});

test.describe("what the walkable room does not change", () => {
  test("a direct visit to /cv is the page: no room and no canvas until the visitor asks for the room", async ({
    page,
  }) => {
    test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 2);
    await page.goto("/cv");

    await expect(page.getByRole("heading", { level: 1, name: "CV" })).toBeVisible();
    await expect(toolbar(page)).toHaveCount(0);
    await expect(page.locator("canvas")).toHaveCount(0);

    // Asking for the room is what loads the scene; then the room is shown, on the same address.
    await page.getByRole("button", { name: ROOM_TEXT.walkRoom }).click();
    await expectRoomMode(page, "exploring");
    await expect(page).toHaveURL(/\/cv$/);
    await expect(page.locator("canvas")).toHaveCount(1);
    await expect(sceneHost(page)).toHaveAttribute("data-scene-view", "room");
    expect(await scene(page, (probe) => probe.view)).toBe("room");

    // And from there the way out leads to the square, at the door of this house.
    await page.getByRole("button", { name: ROOM_TEXT.leave }).click();
    await expectBackOnSquare(page, "cv");
  });

  test("a house without a room still opens as its page", async ({ page }) => {
    test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 2);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openSquare(page);
    await barEntry(page, "about").click();
    await expectEntered(page, "about");

    await expect(page.getByRole("heading", { level: 1, name: "Hakkımda" })).toBeVisible();
    await expect(toolbar(page)).toHaveCount(0);
    await expect(sceneHost(page)).toHaveAttribute("data-scene-view", "hidden");
    expect(await scene(page, (probe) => probe.frameloop)).toBe("never");
  });
});
