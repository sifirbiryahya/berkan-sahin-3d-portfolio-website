import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { BOAT_DOCK } from "@/config/pier/boat";
import { VEHICLE_TEXT } from "@/config/usables";
import { COAST_X } from "@/config/world";

import { SCENE_TIMEOUT_MS, WALK_TIMEOUT_MS, bar, openSquare, scene } from "./helpers";
import { AXE_TAGS, seedSettings } from "./settingsHelpers";

/**
 * The walkable pier and its motor boat (stage 12E, docs/adr/0019 and 0020): the character walks
 * out on the deck, boards the boat with a click (or "Aletler", "Tekne"), drives it with the arrow
 * keys or by clicking the sea, and gets off with "İn" or Escape (the boat drives itself back to its
 * mooring first when it is away). The click points come from the scene probe (`life.usableScreen`).
 */

const districtButton = (page: Page) => bar(page).getByRole("button", { name: "Bölgeler" });
const toolsButton = (page: Page) => page.getByRole("button", { name: "Aletler" });
const leaveButton = (page: Page) =>
  page.getByRole("button", { name: VEHICLE_TEXT.boat.leaveLabel });
const status = (page: Page) => page.getByTestId("activity-status");

/** How far (metres) the boat must have gone from where it was for "it moved". */
const MOVED_M = 3;
/** The click on the sea is this many pixels beside the boat (kept inside the screen). */
const SEA_CLICK_OFFSET_PX = 260;
/** Two readings of a click point closer than this (pixels) count as the camera having settled. */
const STEADY_PX = 1;

/** Opens the square, waits for the districts and goes to the pier from the bar's list. */
async function openPier(page: Page): Promise<void> {
  await openSquare(page);
  await expect
    .poll(() => scene(page, (probe) => probe.districtsBuilt), { timeout: SCENE_TIMEOUT_MS })
    .toBeGreaterThan(0);
  await districtButton(page).click();
  await bar(page).locator('[data-district="pier"]').click();
  await expect
    .poll(() => scene(page, (probe) => probe.player.district), { timeout: WALK_TIMEOUT_MS })
    .toBe("pier");
  // The district starts at the gate, the arrival lies in the middle of the deck: wait until it stands there.
  await expect
    .poll(() => scene(page, (probe) => probe.player.moving), { timeout: WALK_TIMEOUT_MS })
    .toBe(false);
}

/** The screen point of a usable once the follow camera has stopped gliding. */
async function steadyPoint(page: Page, id: string): Promise<{ x: number; y: number }> {
  const read = () => scene(page, (probe) => probe.life.usableScreen[id] ?? null);
  let last = await read();
  await expect
    .poll(
      async () => {
        const now = await read();
        const steady =
          now !== null &&
          last !== null &&
          now.visible &&
          Math.hypot(now.x - last.x, now.y - last.y) < STEADY_PX;
        last = now;
        return steady;
      },
      { timeout: WALK_TIMEOUT_MS },
    )
    .toBe(true);
  if (!last) throw new Error(`no click point for ${id}`);
  return last;
}

async function clickAt(page: Page, at: { x: number; y: number }, isMobile: boolean): Promise<void> {
  if (isMobile) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
}

/** Clicks (or taps) the boat where the probe says it is on the screen. */
async function clickBoat(page: Page, isMobile: boolean): Promise<void> {
  await clickAt(page, await steadyPoint(page, "boat"), isMobile);
}

/** Boards the boat with a click and waits until the ride has started. */
async function board(page: Page, isMobile: boolean): Promise<void> {
  await clickBoat(page, isMobile);
  await expect
    .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
    .toBe("driving");
  await expect
    .poll(() => scene(page, (probe) => probe.life.vehicle.phase), { timeout: WALK_TIMEOUT_MS })
    .toBe("driving");
}

/** A point on the open water beside the boat, inside the screen. */
async function seaPoint(page: Page): Promise<{ x: number; y: number }> {
  const boat = await steadyPoint(page, "boat");
  const width = page.viewportSize()?.width ?? 0;
  const dx = Math.min(SEA_CLICK_OFFSET_PX, width - boat.x - STEADY_PX * 20);
  return { x: boat.x + dx, y: boat.y };
}

async function boatPlace(page: Page): Promise<{ x: number; z: number }> {
  return scene(page, (probe) => ({ x: probe.life.vehicle.x, z: probe.life.vehicle.z }));
}

/**
 * Holds an arrow key until the boat is `MOVED_M` from `before`. Not for a fixed time: a frame counts
 * for a tenth of a second at most, so on a busy machine the boat gets less far in the same time.
 */
async function driveAway(page: Page, key: string, before: { x: number; z: number }) {
  await page.keyboard.down(key);
  await expect
    .poll(
      async () => {
        const now = await boatPlace(page);
        return Math.hypot(now.x - before.x, now.z - before.z);
      },
      { timeout: WALK_TIMEOUT_MS },
    )
    .toBeGreaterThan(MOVED_M);
  await page.keyboard.up(key);
}

/** Has the boat been moored (where it is moored, at rest)? */
async function expectDocked(page: Page): Promise<void> {
  await expect
    .poll(() => scene(page, (probe) => probe.life.vehicle.docked), { timeout: WALK_TIMEOUT_MS })
    .toBe(true);
}

/** The character stands on the pier, not in the boat. */
async function expectOnThePier(page: Page): Promise<void> {
  await expect
    .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
    .toBe("none");
  const { x, district } = await scene(page, (probe) => probe.player);
  expect(x).toBeGreaterThan(COAST_X);
  expect(district).toBe("pier");
  await expectDocked(page);
}

test.describe("the pier and its boat", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  test("Bölgeler → İskele puts the character on the deck, over the water", async ({ page }) => {
    await seedSettings(page, { hints: false });
    await openPier(page);
    const { x, z } = await scene(page, (probe) => probe.player);
    expect(x).toBeGreaterThan(COAST_X);
    expect(z).toBeGreaterThan(0);
    const vehicle = await scene(page, (probe) => probe.life.vehicle);
    expect(vehicle.docked).toBe(true);
    expect(vehicle.phase).toBe("none");
    // The boat's click point is on the screen from the deck.
    const boat = await scene(page, (probe) => probe.life.usableScreen.boat);
    expect(boat?.visible).toBe(true);
  });

  test("a click on the boat boards it and starts the ride", async ({ page, isMobile }) => {
    await seedSettings(page, { hints: false });
    await openPier(page);
    await board(page, isMobile);
    await expect(status(page)).toHaveText(VEHICLE_TEXT.boat.boarded);
    await expect(leaveButton(page)).toBeVisible();
    await expect(leaveButton(page)).toHaveText(VEHICLE_TEXT.boat.leave);
  });

  test("the arrow key held down moves the boat out to sea", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard only");
    await seedSettings(page, { hints: false });
    await openPier(page);
    await board(page, isMobile);
    const before = await boatPlace(page);
    // East, the way the bow points and the open sea: "up" would run into the pier's head.
    await driveAway(page, "ArrowRight", before);
    const after = await boatPlace(page);
    expect(after.x).toBeGreaterThan(before.x);
    expect(await scene(page, (probe) => probe.life.activity)).toBe("driving");
  });

  test("a click on the sea sends the boat there and it stops", async ({ page, isMobile }) => {
    await seedSettings(page, { hints: false });
    await openPier(page);
    await board(page, isMobile);
    const before = await boatPlace(page);
    await clickAt(page, await seaPoint(page), isMobile);
    await expect
      .poll(
        async () => {
          const now = await boatPlace(page);
          return Math.hypot(now.x - before.x, now.z - before.z);
        },
        { timeout: WALK_TIMEOUT_MS },
      )
      .toBeGreaterThan(MOVED_M);
    // It slows down and stops at the point: the ride goes on, the boat rests.
    await expect
      .poll(() => scene(page, (probe) => probe.life.vehicle.speed), { timeout: WALK_TIMEOUT_MS })
      .toBe(0);
    expect(await scene(page, (probe) => probe.life.activity)).toBe("driving");
    expect((await scene(page, (probe) => probe.life.vehicle)).docked).toBe(false);
  });

  test("İn at the mooring puts the character back on the pier", async ({ page, isMobile }) => {
    await seedSettings(page, { hints: false });
    await openPier(page);
    await board(page, isMobile);
    await leaveButton(page).click();
    await expectOnThePier(page);
    await expect(status(page)).toHaveText(VEHICLE_TEXT.boat.left);
    // The focus goes back to the list of things to use.
    await expect(toolsButton(page)).toBeFocused();
  });

  test("İn far out at sea: the boat sails back first, then the character gets off", async ({
    page,
    isMobile,
  }) => {
    await seedSettings(page, { hints: false });
    await openPier(page);
    await board(page, isMobile);
    await clickAt(page, await seaPoint(page), isMobile);
    await expect
      .poll(async () => (await scene(page, (probe) => probe.life.vehicle)).docked, {
        timeout: WALK_TIMEOUT_MS,
      })
      .toBe(false);
    await expect
      .poll(() => scene(page, (probe) => probe.life.vehicle.speed), { timeout: WALK_TIMEOUT_MS })
      .toBe(0);
    // Far from the mooring: "İn" does not get off at once, the boat sails back first.
    await expect
      .poll(
        async () => {
          const { x, z } = await boatPlace(page);
          return Math.hypot(x - BOAT_DOCK.x, z - BOAT_DOCK.z);
        },
        { timeout: WALK_TIMEOUT_MS },
      )
      .toBeGreaterThan(BOAT_DOCK.dockRadiusM);
    await leaveButton(page).click();
    await expect
      .poll(() => scene(page, (probe) => probe.life.vehicle.phase), { timeout: WALK_TIMEOUT_MS })
      .toBe("returning");
    // The button shows the way back: a press now would moor the boat at once.
    await expect(page.getByRole("button", { name: VEHICLE_TEXT.boat.leaveNowLabel })).toHaveText(
      VEHICLE_TEXT.boat.leaveNow,
    );
    await expectOnThePier(page);
    await expect(status(page)).toHaveText(VEHICLE_TEXT.boat.left);
  });

  test("Escape gets off too", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard only");
    await seedSettings(page, { hints: false });
    await openPier(page);
    await board(page, isMobile);
    await page.keyboard.press("Escape");
    await expectOnThePier(page);
  });

  test("the keyboard: Aletler, Tekne boards, the arrows drive, Escape gets off", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "keyboard only");
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openPier(page);
    const toggle = toolsButton(page);
    await expect(toggle).toBeVisible();
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-usable="boat"]')).toBeFocused();
    await page.keyboard.press("Enter");
    await expect
      .poll(() => scene(page, (probe) => probe.life.vehicle.phase), { timeout: WALK_TIMEOUT_MS })
      .toBe("driving");
    // "Aletler" is gone while driving (the mooring lies outside the pier's bounds): the focus is
    // on "İn", not on the page.
    await expect(leaveButton(page)).toBeFocused();
    const before = await boatPlace(page);
    await driveAway(page, "ArrowDown", before);
    const after = await boatPlace(page);
    // South, away from the pier: the boat turns to the key and goes.
    expect(after.z).toBeGreaterThan(before.z);
    // The letters steer too, with the focus still on "İn" (a letter does not press it).
    await expect(leaveButton(page)).toBeFocused();
    await driveAway(page, "KeyS", after);
    await page.keyboard.press("Escape");
    await expectOnThePier(page);
  });

  test("under reduced motion the boat still drives and goes back to its mooring at once", async ({
    page,
    isMobile,
  }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openPier(page);
    await board(page, isMobile);
    const before = await boatPlace(page);
    await clickAt(page, await seaPoint(page), isMobile);
    await expect
      .poll(
        async () => {
          const now = await boatPlace(page);
          return Math.hypot(now.x - before.x, now.z - before.z);
        },
        { timeout: WALK_TIMEOUT_MS },
      )
      .toBeGreaterThan(MOVED_M);
    await leaveButton(page).click();
    await expectOnThePier(page);
  });

  test("on a phone a tap boards the boat and a tap on the sea sends it", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "touch screen only");
    await seedSettings(page, { hints: false });
    await openPier(page);
    await board(page, true);
    const before = await boatPlace(page);
    await page.touchscreen.tap(...(await tapPoint(page)));
    await expect
      .poll(
        async () => {
          const now = await boatPlace(page);
          return Math.hypot(now.x - before.x, now.z - before.z);
        },
        { timeout: WALK_TIMEOUT_MS },
      )
      .toBeGreaterThan(MOVED_M);
    await leaveButton(page).tap();
    await expectOnThePier(page);
  });

  test("the open list and the ride's button pass axe", async ({ page, isMobile }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openPier(page);
    await toolsButton(page).click();
    const open = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
    expect(open.violations).toEqual([]);
    await page.locator('[data-usable="boat"]').click();
    await expect(leaveButton(page)).toBeVisible();
    await expect
      .poll(() => scene(page, (probe) => probe.life.vehicle.phase), { timeout: WALK_TIMEOUT_MS })
      .toBe("driving");
    const driving = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
    expect(driving.violations, isMobile ? "phone" : "desktop").toEqual([]);
  });
});

/** Where a phone taps the sea: beside the boat, inside the narrow screen. */
async function tapPoint(page: Page): Promise<[number, number]> {
  const at = await seaPoint(page);
  return [at.x, at.y];
}
