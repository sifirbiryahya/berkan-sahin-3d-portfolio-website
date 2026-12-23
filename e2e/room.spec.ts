import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { INTERIOR_ROOMS, ROOM_FPS, ROOM_TEXT } from "@/config/interiorRooms";
import { MODEL_STALL } from "@/config/models";
import { ROOM_SHELL } from "@/config/rooms";
import { WORLD_BUILD_UNCLAIMED_TTL_MS } from "@/config/scene";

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
import { seedSettings } from "./settingsHelpers";

/**
 * The walkable interior of the CV house (docs/adr/0013, 0014), against the production build: in
 * through the door, around the room in first person (W A S D, dragging to look, a tap on the
 * floor), the CV projected on the wall, and out again; plus what must not change (a direct visit
 * is the 2D page, the other houses have their rooms, see rooms.spec.ts).
 */

const room = INTERIOR_ROOMS.cv;
if (room === undefined) throw new Error("the CV house has a walkable room");
const screenSpec = room.screen;
if (screenSpec === null) throw new Error("the CV room has a projection screen");
const screenButton = room.text.goToScreen;
if (screenButton === null) throw new Error("the CV room walks to its projection");
const cvDownload = room.download;
if (cvDownload === null) throw new Error("the CV room offers the CV");
/** The real CV is tens of kilobytes; the old placeholder was under one. */
const MIN_CV_BYTES = 10_000;

/** How near a walk has to end to where it was sent. */
const ARRIVE_TOLERANCE_M = 0.6;
/** How far off the heading of a requested walk may end (degrees). */
const HEADING_TOLERANCE_DEG = 15;
const ROUND_TRIPS = 2;
/** Walking forward from the spawn has to cover at least this much before the test lets go. */
const WALKED_M = 0.8;
/** The back wall is at z = -depth / 2 (4 m); the walk area stops the visitor well short of it. */
const BACK_WALL_Z = -3.6;
/** Far enough along the way to the back wall to be sure the visitor met it. */
const NEAR_BACK_WALL_Z = -3.3;
/** The front wall's counterpart: the visitor walking backwards stops before this. */
const FRONT_WALL_Z = 3.6;
/** A drag across the canvas: long enough to turn the view clearly, short enough to stay inside. */
const DRAG_PX = 220;
const DRAG_STEPS = 12;
/** The view has turned when its heading changed by more than this (degrees). */
const TURNED_DEG = 10;
const FULL_TURN_DEG = 360;
const HALF_TURN_DEG = 180;
/** Time to let a held key act for a few frames, even on a slow software renderer. */
const KEY_HOLD_MS = 400;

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
  // The visitor walks in from the threshold; then the room waits for commands.
  await expect
    .poll(() => scene(page, (probe) => probe.player.moving), { timeout: WALK_TIMEOUT_MS })
    .toBe(false);
  await expectRoomMode(page, "exploring");
}

async function distanceTo(page: Page, point: { x: number; z: number }): Promise<number> {
  const player = await scene(page, (probe) => probe.player);
  return Math.hypot(player.x - point.x, player.z - point.z);
}

/** The heading the view has, in degrees (see `roomLook`: 0 faces +z, rising turns left). */
async function lookYaw(page: Page): Promise<number> {
  return scene(page, (probe) => probe.roomLook.yawDeg);
}

/** The shortest angle from one heading to another, in (-180, 180]. */
function angleBetween(fromDeg: number, toDeg: number): number {
  let diff = (toDeg - fromDeg) % FULL_TURN_DEG;
  if (diff > HALF_TURN_DEG) diff -= FULL_TURN_DEG;
  if (diff <= -HALF_TURN_DEG) diff += FULL_TURN_DEG;
  return diff;
}

/** Holds a key (by physical code, as the room reads them) while `action` runs, then lets go. */
async function holdingKey(page: Page, code: string, action: () => Promise<void>): Promise<void> {
  await page.keyboard.down(code);
  try {
    await action();
  } finally {
    await page.keyboard.up(code);
  }
}

/** Takes the focus off whatever has it (W A S D are ignored while a button or link is focused). */
async function releaseFocus(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
}

/** Drags across the middle of the canvas with the left button, by `dx` and `dy` pixels. */
async function dragLook(page: Page, dx: number, dy: number): Promise<void> {
  const box = await page.locator("canvas").boundingBox();
  if (box === null) throw new Error("the canvas has no box");
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + dx, startY + dy, { steps: DRAG_STEPS });
  await page.mouse.up();
}

test.describe("the walkable CV room", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  test("the door leads into the room: the same canvas, the CV on the wall, the page set aside", async ({
    page,
  }) => {
    const problems = collectProblems(page);
    await enterRoom(page);

    // The room, not the page: one heading, the page's content and backdrop hidden, the toolbar up.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(room.label);
    await expect(page.getByTestId("interior-content")).toBeHidden();
    await expect(toolbar(page)).toBeVisible();
    await expect(sceneHost(page)).toHaveAttribute("data-scene-active", "true");
    await expect(page.getByTestId("room-announcer")).toHaveText(
      `${room.label} ${room.text.entered}`,
    );
    // There is no panel: the CV is on the wall, its text is the page view.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText(room.text.textAlternative)).toBeAttached();

    // The CV itself is one link away: the real PDF, not a placeholder.
    const download = page.getByRole("link", { name: cvDownload.label });
    await expect(download).toHaveAttribute("download", cvDownload.fileName);
    const pdf = await page.request.get((await download.getAttribute("href")) ?? "");
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toContain("application/pdf");
    expect((await pdf.body()).byteLength).toBeGreaterThan(MIN_CV_BYTES);

    // The scene really draws the room, and the projection is in view on arrival.
    expect(await scene(page, (probe) => probe.view)).toBe("room");
    expect(await scene(page, (probe) => probe.frameloop)).toBe("always");
    const before = await scene(page, (probe) => probe.frames);
    await expect
      .poll(() => scene(page, (probe) => probe.frames), { timeout: SEQUENCE_TIMEOUT_MS })
      .toBeGreaterThan(before);
    expect(await distanceTo(page, room.spawn)).toBeLessThan(ARRIVE_TOLERANCE_M);
    await expect
      .poll(() => scene(page, (probe) => probe.roomScreen.screen.visible), {
        timeout: SEQUENCE_TIMEOUT_MS,
      })
      .toBe(true);

    expect(problems.filter(isRealProblem)).toEqual([]);
  });

  test("W walks forward and the wall stops the visitor", async ({ page }) => {
    await enterRoom(page);

    const start = await scene(page, (probe) => probe.player);
    await holdingKey(page, "KeyW", async () => {
      await expect
        .poll(() => scene(page, (probe) => probe.player.z), { timeout: WALK_TIMEOUT_MS })
        .toBeLessThan(start.z - WALKED_M);
      // On to the back wall: the walk area ends before the wall does.
      await expect
        .poll(() => scene(page, (probe) => probe.player.z), { timeout: WALK_TIMEOUT_MS })
        .toBeLessThan(NEAR_BACK_WALL_Z);
      await page.waitForTimeout(KEY_HOLD_MS);
    });

    await expect
      .poll(() => scene(page, (probe) => probe.player.moving), { timeout: SEQUENCE_TIMEOUT_MS })
      .toBe(false);
    const end = await scene(page, (probe) => probe.player);
    expect(end.z).toBeGreaterThan(BACK_WALL_Z);
    expect(Math.abs(end.x)).toBeLessThan(ROOM_SHELL.width / 2);
  });

  test("S walks backwards and the front wall stops the visitor", async ({ page }) => {
    await enterRoom(page);

    const start = await scene(page, (probe) => probe.player);
    await holdingKey(page, "ArrowDown", async () => {
      await expect
        .poll(() => scene(page, (probe) => probe.player.z), { timeout: WALK_TIMEOUT_MS })
        .toBeGreaterThan(start.z + WALKED_M);
      await page.waitForTimeout(KEY_HOLD_MS);
    });

    await expect
      .poll(() => scene(page, (probe) => probe.player.moving), { timeout: SEQUENCE_TIMEOUT_MS })
      .toBe(false);
    expect(await scene(page, (probe) => probe.player.z)).toBeLessThan(FRONT_WALL_Z);
  });

  test("the arrow keys turn the view, dragging looks around and does not walk", async ({
    page,
  }) => {
    await enterRoom(page);

    // ArrowLeft turns left: the heading rises.
    const first = await lookYaw(page);
    await holdingKey(page, "ArrowLeft", async () => {
      await expect
        .poll(async () => angleBetween(first, await lookYaw(page)), {
          timeout: WALK_TIMEOUT_MS,
        })
        .toBeGreaterThan(TURNED_DEG);
    });

    // A drag to the right lowers the heading, and its release is not a click: nobody walks.
    const before = await lookYaw(page);
    const moves = await scene(page, (probe) => probe.player.moves);
    await dragLook(page, DRAG_PX, 0);
    await expect
      .poll(async () => angleBetween(before, await lookYaw(page)), { timeout: WALK_TIMEOUT_MS })
      .toBeLessThan(-TURNED_DEG);
    expect(await scene(page, (probe) => probe.player.moves)).toBe(moves);
    expect(await scene(page, (probe) => probe.player.moving)).toBe(false);
    expect(Math.abs(await scene(page, (probe) => probe.roomLook.pitchDeg))).toBeLessThanOrEqual(
      ROOM_FPS.pitchLimitDeg,
    );
  });

  test("the mouse never walks (a click hands it to the view), the toolbar button walks up to the projection", async ({
    page,
    isMobile,
  }) => {
    await enterRoom(page);

    // Neither a left nor a right click walks, on the projection or on the floor (docs/adr/0017).
    const onWall = await scene(page, (probe) => probe.roomScreen.screen);
    expect(onWall.visible).toBe(true);
    const box = await page.locator("canvas").boundingBox();
    if (box === null) throw new Error("the canvas has no box");
    const moves = await scene(page, (probe) => probe.player.moves);
    await page.mouse.click(box.x + onWall.x, box.y + onWall.y, { button: "right" });
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.85, { button: "right" });
    await page.mouse.click(box.x + onWall.x, box.y + onWall.y);
    // The click asks for the pointer lock (granted later, or refused headless): free it again, and
    // make sure it is gone, or the toolbar click below would land on the locked canvas.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            document.exitPointerLock();
            return document.pointerLockElement === null;
          }),
        { timeout: WALK_TIMEOUT_MS },
      )
      .toBe(true);
    // The mouse-look layer is not rendered on a coarse pointer (RoomLookOverlay).
    if (!isMobile) await expect(page.locator('[data-room-look="false"]')).toBeVisible();
    // Nothing walked meanwhile: the character is where it was and still.
    await expect
      .poll(() => scene(page, (probe) => probe.player.moving), { timeout: WALK_TIMEOUT_MS })
      .toBe(false);
    expect(await scene(page, (probe) => probe.player.moves)).toBe(moves);
    expect(await scene(page, (probe) => probe.player.moving)).toBe(false);
    await expectRoomMode(page, "exploring");

    // The button walks to the reading spot; keys take the visitor away; the button brings them back.
    await page.getByRole("button", { name: screenButton }).click();
    await expect
      .poll(() => distanceTo(page, screenSpec.approach), { timeout: WALK_TIMEOUT_MS })
      .toBeLessThan(ARRIVE_TOLERANCE_M);
    await expectRoomMode(page, "exploring");
    await expect
      .poll(async () => Math.abs(angleBetween(screenSpec.approach.yawDeg, await lookYaw(page))), {
        timeout: WALK_TIMEOUT_MS,
      })
      .toBeLessThan(HEADING_TOLERANCE_DEG);
    await releaseFocus(page);
    await holdingKey(page, "KeyS", async () => {
      await expect
        .poll(() => distanceTo(page, screenSpec.approach), { timeout: WALK_TIMEOUT_MS })
        .toBeGreaterThan(ARRIVE_TOLERANCE_M);
    });
    await page.getByRole("button", { name: screenButton }).click();
    await expect
      .poll(() => distanceTo(page, screenSpec.approach), { timeout: WALK_TIMEOUT_MS })
      .toBeLessThan(ARRIVE_TOLERANCE_M);
    await expectRoomMode(page, "exploring");
    await expect
      .poll(async () => Math.abs(angleBetween(screenSpec.approach.yawDeg, await lookYaw(page))), {
        timeout: WALK_TIMEOUT_MS,
      })
      .toBeLessThan(HEADING_TOLERANCE_DEG);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("with the keyboard alone: to the door by walking, and out to the square", async ({
    page,
  }) => {
    await enterRoom(page);

    // Backwards from the spawn leads to the door (the view looks away from it).
    await holdingKey(page, "KeyS", async () => {
      await expectZone(page, "exit");
    });
    await expect
      .poll(() => scene(page, (probe) => probe.player.moving), { timeout: SEQUENCE_TIMEOUT_MS })
      .toBe(false);
    await expectZone(page, "exit");
    await expect(page.getByTestId("room-prompt")).toContainText(
      `${ROOM_TEXT.enterKey}: ${ROOM_TEXT.leave}`,
    );
    await expect(page.getByTestId("room-announcer")).toHaveText(ROOM_TEXT.announce.atExit);

    await page.keyboard.press("Enter");
    await expectBackOnSquare(page, "cv");
    expect(await scene(page, (probe) => probe.view)).toBe("square");
  });

  test("the toolbar is reachable by Tab, and its button leaves for the square", async ({
    page,
  }) => {
    await enterRoom(page);

    const goToScreen = page.getByRole("button", { name: screenButton });
    const leave = page.getByRole("button", { name: ROOM_TEXT.leave });
    await goToScreen.focus();
    // The CV's download sits between them (docs/adr/0018).
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: cvDownload.label })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(leave).toBeFocused();

    // Enter on a focused button presses that button.
    await page.keyboard.press("Enter");
    await expectBackOnSquare(page, "cv");
    expect(await scene(page, (probe) => probe.view)).toBe("square");
  });

  test("a key pressed with a modifier is not a step", async ({ page }) => {
    await enterRoom(page);

    const start = await scene(page, (probe) => probe.player);
    await page.keyboard.down("Control");
    try {
      await holdingKey(page, "KeyW", () => page.waitForTimeout(KEY_HOLD_MS));
    } finally {
      await page.keyboard.up("Control");
    }
    const after = await scene(page, (probe) => probe.player);
    expect(Math.hypot(after.x - start.x, after.z - start.z)).toBeLessThan(WALKED_M / 4);
  });

  test("W A S D leave a focused toolbar button alone, the arrow keys still walk", async ({
    page,
  }) => {
    await enterRoom(page);

    await page.getByRole("button", { name: screenButton }).focus();
    const start = await scene(page, (probe) => probe.player);
    await holdingKey(page, "KeyW", () => page.waitForTimeout(KEY_HOLD_MS));
    const idle = await scene(page, (probe) => probe.player);
    expect(Math.hypot(idle.x - start.x, idle.z - start.z)).toBeLessThan(WALKED_M / 4);

    await holdingKey(page, "ArrowUp", async () => {
      await expect
        .poll(() => scene(page, (probe) => probe.player.z), { timeout: WALK_TIMEOUT_MS })
        .toBeLessThan(start.z - WALKED_M);
    });
  });

  test("has no axe violations in the room", async ({ page }) => {
    await enterRoom(page);

    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await holdingKey(page, "KeyS", async () => {
      await expectZone(page, "exit");
    });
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
    // A fixed tier: the high tier's composer holds a geometry and textures of its own, and a step up
    // between the two counts would read as a leak.
    await seedSettings(page, { quality: "medium" });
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

test("a picture that hangs is asked for again on the next visit to the room", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "the same loader on every screen");
  // The load gives up, then its unclaimed furniture is let go.
  const STALL_MS =
    MODEL_STALL.checkEveryMs * (MODEL_STALL.checks + 2) + WORLD_BUILD_UNCLAIMED_TTL_MS;
  test.setTimeout(SCENE_TIMEOUT_MS * 2 + WALK_TIMEOUT_MS * 3 + STALL_MS);
  await seedSettings(page, { quality: "medium" });
  let asked = 0;
  await page.route("**/room-cv-orm.webp", async (route) => {
    asked += 1;
    // The first request never gets an answer.
    if (asked > 1) await route.continue();
  });
  await openSquare(page);
  await barEntry(page, "cv").click();
  await expectEntered(page, "cv");
  await expect.poll(() => asked, { timeout: SCENE_TIMEOUT_MS }).toBe(1);
  // The room does not wait for it: the page shows instead. The load gives the picture up meanwhile.
  await page.waitForTimeout(STALL_MS);
  await page.goBack();
  await expectBackOnSquare(page, "cv");
  await barEntry(page, "cv").click();
  await expectEntered(page, "cv");
  await expect.poll(() => asked, { timeout: SCENE_TIMEOUT_MS }).toBe(2);
});

test.describe("the walkable room under reduced motion", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 2);

  test("the visitor is placed, not walked: on arrival and by the toolbar; keys still walk", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openSquare(page);
    await barEntry(page, "cv").click();
    await expectEntered(page, "cv");
    await expectRoomMode(page, "exploring");

    // Placed on the spawn point: no walk in from the threshold, and the projection in view.
    expect(await distanceTo(page, room.spawn)).toBeLessThan(ARRIVE_TOLERANCE_M);
    expect(await scene(page, (probe) => probe.player.moving)).toBe(false);
    expect(await scene(page, (probe) => probe.roomScreen.screen.visible)).toBe(true);

    const moves = await scene(page, (probe) => probe.player.moves);
    await page.getByRole("button", { name: screenButton }).click();
    await expect
      .poll(() => scene(page, (probe) => probe.player.moves), { timeout: WALK_TIMEOUT_MS })
      .toBeGreaterThan(moves);
    expect(await distanceTo(page, screenSpec.approach)).toBeLessThan(ARRIVE_TOLERANCE_M);
    await expectRoomMode(page, "exploring");

    // The keys are not an animation: they walk all the same (once the button lets go of the focus).
    await releaseFocus(page);
    const start = await scene(page, (probe) => probe.player.z);
    await holdingKey(page, "KeyS", async () => {
      await expect
        .poll(() => scene(page, (probe) => probe.player.z), { timeout: WALK_TIMEOUT_MS })
        .toBeGreaterThan(start + WALKED_M);
    });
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
});
