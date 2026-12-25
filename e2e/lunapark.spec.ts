import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { MUSIC_TEXT } from "@/config/audio";
import {
  BALLOON_RULES,
  BALLOON_TEXT,
  balloonLabel,
  shotText,
} from "@/config/lunapark/balloonRules";
import { BALLOON_CAMERA, BALLOON_WALL } from "@/config/lunapark/balloonStall";
import { RIDES } from "@/config/lunapark/rides";
import type { RideId } from "@/config/lunapark/names";
import { VEHICLES } from "@/config/vehicles";
import { SETTINGS_TEXT } from "@/config/settings";
import { RIDE_BUTTON_TEXT, RIDE_REFUSED_TEXT, RIDE_TEXT, VEHICLE_TEXT } from "@/config/usables";

import { SCENE_TIMEOUT_MS, WALK_TIMEOUT_MS, bar, openSquare, scene } from "./helpers";
import { AXE_TAGS, seedSettings } from "./settingsHelpers";

/**
 * The fun fair, its rides (stage 12F, docs/adr/0019 and 0020) and what stage 18 added to it (the roller
 * coaster, the bumper cars and the balloon game): the character walks in from
 * "Bölgeler", boards the ferris wheel, the carousel or the swinging ship with a click (or "Aletler"),
 * is carried until "İn" (or Escape) stops the ride and gets off at the boarding point, and a second
 * press ("Hemen in") gets off at once. Under reduced motion the ride does not move. The click points
 * come from the scene probe (`life.usableScreen`), what the ride does from `life.ride`.
 */

const districtButton = (page: Page) => bar(page).getByRole("button", { name: "Bölgeler" });
const toolsButton = (page: Page) => page.getByRole("button", { name: "Aletler" });
const leaveButton = (page: Page) => page.getByRole("button", { name: RIDE_BUTTON_TEXT.leaveLabel });
const leaveNowButton = (page: Page) =>
  page.getByRole("button", { name: RIDE_BUTTON_TEXT.leaveNowLabel });
const status = (page: Page) => page.getByTestId("activity-status");

/** How far (metres) the seat must have risen above where it started for "the wheel carried it up". */
const SEAT_RISE_M = 2;
/** How wide (radians) the ship must have swung at some moment for "it swings". */
const SWING_RAD = 0.25;
/** A window of 1280 by 1024 at 400% zoom (WCAG 1.4.10). */
const ZOOMED_WINDOW = { width: 320, height: 256 };
/** This share of a focused button must be seen, not cut off by the panel's edge. */
const MOSTLY_SEEN = 0.8;
/** Two readings of a click point closer than this (pixels) count as the camera having settled. */
const STEADY_PX = 1;
/** How near (metres) to its boarding point the character must be after getting off. */
const BOARDING_TOLERANCE_M = 0.5;
/** A still ride is watched this long (ms) to see that it did not move. */
const STILL_WATCH_MS = 1500;

type Viewport = { width: number; height: number };

/** The screens on which nothing may stand in front of a balloon (stage 19). */
const BALLOON_SCREENS: readonly Viewport[] = [
  { width: 667, height: 375 },
  { width: 844, height: 390 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];
/** Text at twice its size, the layout as it is (WCAG 1.4.4). */
const DOUBLE_TEXT = "html { font-size: 200% !important; }";
/** A low window: the game's panel has to scroll. */
const LOW_WINDOW: Viewport = { width: 667, height: 375 };
const PHONE: Viewport = { width: 390, height: 844 };

/**
 * The balloons that have something of the page over them: the middle and the four sides of each, as
 * large as they are drawn, must be the canvas. Their size comes from two neighbours of a row.
 */
async function coveredBalloons(page: Page): Promise<number[]> {
  const balloons = await scene(page, (probe) => probe.life.balloonScreen);
  const [first, second] = balloons;
  // Not published yet: not a pass (the caller polls).
  if (!first || !second) return [-1];
  const pxPerM = Math.abs(second.x - first.x) / BALLOON_WALL.columnM;
  const halfX = BALLOON_CAMERA.side.balloonHalfM.x * pxPerM;
  const halfY = BALLOON_CAMERA.side.balloonHalfM.y * pxPerM;
  return page.evaluate(
    ({ points, halfX, halfY }) =>
      points.flatMap(({ x, y }, index) => {
        const probes = [
          [x, y],
          [x - halfX, y],
          [x + halfX, y],
          [x, y - halfY],
          [x, y + halfY],
        ] as const;
        const clear = probes.every(
          ([px, py]) => document.elementFromPoint(px, py) instanceof HTMLCanvasElement,
        );
        return clear ? [] : [index];
      }),
    { points: balloons, halfX, halfY },
  );
}

/** Opens the square, waits for the districts and goes to the fun fair from the bar's list. */
async function openLunapark(page: Page, viewport?: Viewport): Promise<void> {
  await openSquare(page, viewport);
  await expect
    .poll(() => scene(page, (probe) => probe.districtsBuilt), { timeout: SCENE_TIMEOUT_MS })
    .toBeGreaterThan(0);
  await districtButton(page).click();
  await bar(page).locator('[data-district="lunapark"]').click();
  await expect
    .poll(() => scene(page, (probe) => probe.player.district), { timeout: WALK_TIMEOUT_MS })
    .toBe("lunapark");
  // The district starts at the gate and walks to the arrival: wait until it stands there.
  await expect
    .poll(() => scene(page, (probe) => probe.player.moving), { timeout: WALK_TIMEOUT_MS })
    .toBe(false);
}

/** The screen point of a ride once the follow camera has stopped gliding. */
async function steadyPoint(page: Page, id: RideId): Promise<{ x: number; y: number }> {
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

async function clickRide(page: Page, id: RideId, isMobile: boolean): Promise<void> {
  const at = await steadyPoint(page, id);
  if (isMobile) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
}

const ridePhase = (page: Page) => scene(page, (probe) => probe.life.ride.phase);

/** Boards a ride with a click and waits until it carries the character. */
async function board(page: Page, id: RideId, isMobile: boolean): Promise<void> {
  await clickRide(page, id, isMobile);
  await expect
    .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
    .toBe("riding");
  await expect.poll(() => ridePhase(page), { timeout: WALK_TIMEOUT_MS }).toBe("running");
  expect((await scene(page, (probe) => probe.life.ride)).id).toBe(id);
}

/** The character stands on the ground at the ride's boarding point, not on the ride. */
async function expectAtBoardingPoint(page: Page, id: RideId): Promise<void> {
  await expect
    .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
    .toBe("none");
  const { x, z, district } = await scene(page, (probe) => probe.player);
  const { boarding } = RIDES[id];
  expect(Math.hypot(x - boarding.x, z - boarding.z)).toBeLessThan(BOARDING_TOLERANCE_M);
  expect(district).toBe("lunapark");
}

test.describe("the fun fair and its rides", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  test("Bölgeler → Lunapark puts the character inside, with the rides in view", async ({
    page,
  }) => {
    await seedSettings(page, { hints: false });
    await openLunapark(page);
    expect((await scene(page, (probe) => probe.player)).district).toBe("lunapark");
    for (const id of ["wheel", "carousel", "ship"] as const) {
      const point = await scene(page, (probe) => probe.life.usableScreen[id]);
      expect(point?.visible, id).toBe(true);
    }
    expect((await scene(page, (probe) => probe.life.ride)).id).toBe("none");
  });

  test("a click on the wheel boards it, it carries the rider up, İn stops it and gets off", async ({
    page,
    isMobile,
  }) => {
    await seedSettings(page, { hints: false });
    await openLunapark(page);
    await board(page, "wheel", isMobile);
    await expect(status(page)).toHaveText(RIDE_TEXT.wheel.started);
    await expect(leaveButton(page)).toBeVisible();
    await expect(leaveButton(page)).toHaveText(RIDE_BUTTON_TEXT.leave);
    const start = (await scene(page, (probe) => probe.life.ride)).seatY;
    await expect
      .poll(async () => (await scene(page, (probe) => probe.life.ride)).seatY, {
        timeout: WALK_TIMEOUT_MS,
      })
      .toBeGreaterThan(start + SEAT_RISE_M);
    await (isMobile ? leaveButton(page).tap() : leaveButton(page).click());
    await expect.poll(() => ridePhase(page), { timeout: WALK_TIMEOUT_MS }).toBe("stopping");
    await expect(status(page)).toHaveText(RIDE_TEXT.wheel.stopping);
    // The button shows that a second press gets off at once.
    await expect(leaveNowButton(page)).toHaveText(RIDE_BUTTON_TEXT.leaveNow);
    await expectAtBoardingPoint(page, "wheel");
    await expect(status(page)).toHaveText(RIDE_TEXT.wheel.left);
    await expect(toolsButton(page)).toBeFocused();
  });

  test("Hemen in gets off the wheel at once, while it is still stopping", async ({
    page,
    isMobile,
  }) => {
    await seedSettings(page, { hints: false });
    await openLunapark(page);
    await board(page, "wheel", isMobile);
    const start = (await scene(page, (probe) => probe.life.ride)).seatY;
    await expect
      .poll(async () => (await scene(page, (probe) => probe.life.ride)).seatY, {
        timeout: WALK_TIMEOUT_MS,
      })
      .toBeGreaterThan(start + SEAT_RISE_M);
    await leaveButton(page).click();
    await leaveNowButton(page).click();
    await expectAtBoardingPoint(page, "wheel");
    await expect(status(page)).toHaveText(RIDE_TEXT.wheel.left);
  });

  test("the carousel carries the rider round and Escape gets off", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard only");
    await seedSettings(page, { hints: false });
    await openLunapark(page);
    await board(page, "carousel", isMobile);
    const start = (await scene(page, (probe) => probe.life.ride)).angle;
    await expect
      .poll(async () => (await scene(page, (probe) => probe.life.ride)).angle, {
        timeout: WALK_TIMEOUT_MS,
      })
      .toBeGreaterThan(start + SWING_RAD);
    await page.keyboard.press("Escape");
    await expect.poll(() => ridePhase(page), { timeout: WALK_TIMEOUT_MS }).toBe("stopping");
    await expectAtBoardingPoint(page, "carousel");
    await expect(status(page)).toHaveText(RIDE_TEXT.carousel.left);
  });

  test("the keyboard: Aletler, Atlı karınca, then Escape; the focus comes back to Aletler", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "keyboard only");
    await seedSettings(page, { hints: false });
    await openLunapark(page);
    const toggle = toolsButton(page);
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-usable="wheel"]')).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator('[data-usable="carousel"]')).toBeFocused();
    await page.keyboard.press("Enter");
    // The ride starts when the character has walked to its boarding point and a horse is there.
    await expect.poll(() => ridePhase(page), { timeout: WALK_TIMEOUT_MS }).toBe("running");
    expect((await scene(page, (probe) => probe.life.ride)).id).toBe("carousel");
    // The menu stays (the character is still in the district): the focus is on "İn".
    await expect(leaveButton(page)).toBeFocused();
    await expect(status(page)).toHaveText(RIDE_TEXT.carousel.started);
    await page.keyboard.press("Escape");
    await expect.poll(() => ridePhase(page), { timeout: WALK_TIMEOUT_MS }).toBe("stopping");
    await expectAtBoardingPoint(page, "carousel");
    await expect(toggle).toBeFocused();
  });

  test("the ship swings wider and wider, and Hemen in gets off while it swings", async ({
    page,
    isMobile,
  }) => {
    await seedSettings(page, { hints: false });
    await openLunapark(page);
    await board(page, "ship", isMobile);
    await expect(status(page)).toHaveText(RIDE_TEXT.ship.started);
    // The swing angle goes back and forth: it is its widest seen so far that has to grow.
    let widest = 0;
    await expect
      .poll(
        async () => {
          const { angle } = await scene(page, (probe) => probe.life.ride);
          widest = Math.max(widest, Math.abs(angle));
          return widest;
        },
        { timeout: WALK_TIMEOUT_MS },
      )
      .toBeGreaterThan(SWING_RAD);
    await leaveButton(page).click();
    await expect.poll(() => ridePhase(page), { timeout: WALK_TIMEOUT_MS }).toBe("stopping");
    await expect(status(page)).toHaveText(RIDE_TEXT.ship.stopping);
    await leaveNowButton(page).click();
    await expectAtBoardingPoint(page, "ship");
    await expect(status(page)).toHaveText(RIDE_TEXT.ship.left);
  });

  test("under reduced motion the ride does not move and İn gets off at once", async ({
    page,
    isMobile,
  }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openLunapark(page);
    await board(page, "wheel", isMobile);
    await expect(status(page)).toHaveText(
      `${RIDE_TEXT.wheel.started} ${RIDE_BUTTON_TEXT.stillNote}`,
    );
    const before = await scene(page, (probe) => probe.life.ride);
    // Nothing turns: the angle and the seat stay as they were (watched for a while).
    await page.waitForTimeout(STILL_WATCH_MS);
    const after = await scene(page, (probe) => probe.life.ride);
    expect(after.angle).toBe(before.angle);
    expect(after.seatY).toBeCloseTo(before.seatY, 6);
    await (isMobile ? leaveButton(page).tap() : leaveButton(page).click());
    await expectAtBoardingPoint(page, "wheel");
    await expect(status(page)).toHaveText(RIDE_TEXT.wheel.left);
  });

  test("on a phone a tap boards the wheel and a tap on İn gets off", async ({ page, isMobile }) => {
    test.skip(!isMobile, "touch screen only");
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openLunapark(page);
    await board(page, "wheel", true);
    await expect(leaveButton(page)).toBeVisible();
    await leaveButton(page).tap();
    await expectAtBoardingPoint(page, "wheel");
  });

  test("the open list and the ride's button pass axe", async ({ page, isMobile }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openLunapark(page);
    await toolsButton(page).click();
    const open = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
    expect(open.violations).toEqual([]);
    await page.locator('[data-usable="ship"]').click();
    await expect.poll(() => ridePhase(page), { timeout: WALK_TIMEOUT_MS }).toBe("running");
    await expect(leaveButton(page)).toBeVisible();
    const riding = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
    expect(riding.violations, isMobile ? "phone" : "desktop").toEqual([]);
  });
});

/** Chooses something from the "Aletler" list. */
async function choose(page: Page, id: string): Promise<void> {
  await toolsButton(page).click();
  await page.locator(`[data-usable="${id}"]`).click();
}

const activity = (page: Page) => scene(page, (probe) => probe.life.activity);

test.describe("the roller coaster (stage 18)", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  test("carries the rider up its first hill, and Hemen in gets off", async ({ page }) => {
    await seedSettings(page, { hints: false });
    await openLunapark(page);
    await choose(page, "coaster");
    await expect.poll(() => ridePhase(page), { timeout: WALK_TIMEOUT_MS }).toBe("running");
    const start = (await scene(page, (probe) => probe.life.ride)).seatY;
    await expect
      .poll(async () => (await scene(page, (probe) => probe.life.ride)).seatY, {
        timeout: WALK_TIMEOUT_MS,
      })
      .toBeGreaterThan(start + SEAT_RISE_M);
    await leaveButton(page).click();
    await leaveNowButton(page).click();
    await expectAtBoardingPoint(page, "coaster");
  });

  test("is closed under reduced motion, and says why", async ({ page }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openLunapark(page);
    await choose(page, "coaster");
    await expect(status(page)).toHaveText(RIDE_REFUSED_TEXT.coaster ?? "");
    expect(await activity(page)).toBe("none");
  });
});

test.describe("the bumper cars (stage 18)", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  test("the visitor's car is driven, and Escape gets off with the car back in its place", async ({
    page,
    isMobile,
  }) => {
    await seedSettings(page, { hints: false });
    await openLunapark(page);
    await choose(page, "bumper");
    const vehicle = () => scene(page, (probe) => probe.life.vehicle);
    await expect
      .poll(async () => (await vehicle()).phase, { timeout: WALK_TIMEOUT_MS })
      .toBe("driving");
    expect((await vehicle()).id).toBe("bumper");
    await expect(status(page)).toHaveText(VEHICLE_TEXT.bumper.boarded);
    const { x, z } = VEHICLES.bumper.dock;
    const fromDock = async () => {
      const at = await vehicle();
      return Math.hypot(at.x - x, at.z - z);
    };
    if (isMobile) {
      const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
      await page.touchscreen.tap(width / 2, height / 2);
    } else {
      await page.keyboard.down("w");
    }
    await expect.poll(fromDock, { timeout: WALK_TIMEOUT_MS }).toBeGreaterThan(1);
    if (!isMobile) await page.keyboard.up("w");
    await page.keyboard.press("Escape");
    await expect.poll(() => activity(page), { timeout: WALK_TIMEOUT_MS }).toBe("none");
    await expect(status(page)).toHaveText(VEHICLE_TEXT.bumper.left);
  });
});

test.describe("the balloon game (stage 18)", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  const gameStatus = (page: Page) => page.getByTestId("balloon-status");
  const panel = (page: Page) => page.getByRole("region", { name: BALLOON_TEXT.panelLabel });

  async function openGame(page: Page): Promise<void> {
    await openLunapark(page);
    await choose(page, "balloon");
    await expect.poll(() => activity(page), { timeout: WALK_TIMEOUT_MS }).toBe("playing");
    await expect(panel(page)).toBeVisible();
  }

  test("a click or a tap on a balloon pops it", async ({ page, isMobile }) => {
    await seedSettings(page, { hints: false });
    await openGame(page);
    let last = { x: 0, y: 0 };
    await expect
      .poll(
        async () => {
          const at = await scene(page, (probe) => probe.life.balloonScreen[8] ?? null);
          const steady =
            at !== null && at.visible && Math.hypot(at.x - last.x, at.y - last.y) < STEADY_PX;
          if (at) last = at;
          return steady;
        },
        { timeout: WALK_TIMEOUT_MS },
      )
      .toBe(true);
    await (isMobile ? page.touchscreen.tap(last.x, last.y) : page.mouse.click(last.x, last.y));
    await expect(gameStatus(page)).toHaveText(shotText(true, 1, BALLOON_RULES.darts - 1));
  });

  test("is won with the keyboard alone, played again, and left with Escape", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "keyboard only");
    await seedSettings(page, { hints: false });
    await openLunapark(page);
    await toolsButton(page).focus();
    await page.keyboard.press("Enter");
    await page.locator('[data-usable="balloon"]').focus();
    await page.keyboard.press("Enter");
    const first = page.getByRole("button", { name: balloonLabel(0, false) });
    await expect(first).toBeFocused({ timeout: WALK_TIMEOUT_MS });
    for (let hit = 1; hit <= BALLOON_RULES.toWin; hit += 1) {
      await page.keyboard.press("Enter");
      if (hit < BALLOON_RULES.toWin) await page.keyboard.press("ArrowRight");
    }
    await expect(gameStatus(page)).toHaveText(BALLOON_TEXT.won);
    await expect(page.getByRole("button", { name: BALLOON_TEXT.again })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(panel(page)).toHaveAttribute("data-balloon-game", "ready");
    await page.keyboard.press("Escape");
    await expect.poll(() => activity(page), { timeout: WALK_TIMEOUT_MS }).toBe("none");
    await expect(panel(page)).toBeHidden();
    await expect(toolsButton(page)).toBeFocused();
  });

  test("on a low screen the focus stays in sight when the game ends and begins again", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "keyboard only");
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openLunapark(page, LOW_WINDOW);
    await choose(page, "balloon");
    await expect.poll(() => activity(page), { timeout: WALK_TIMEOUT_MS }).toBe("playing");
    const first = page.getByRole("button", { name: balloonLabel(0, false) });
    await first.focus();
    // The keyboard is in use: the grid shows itself from the first arrow on.
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    for (let hit = 1; hit <= BALLOON_RULES.toWin; hit += 1) {
      await page.keyboard.press("Enter");
      if (hit < BALLOON_RULES.toWin) await page.keyboard.press("ArrowRight");
    }
    const again = page.getByRole("button", { name: BALLOON_TEXT.again });
    await expect(again).toBeFocused();
    await expect(again).toBeInViewport({ ratio: MOSTLY_SEEN });
    await page.keyboard.press("Enter");
    await expect(panel(page)).toHaveAttribute("data-balloon-game", "ready");
    await expect(page.locator("[data-balloon-grid] button:focus")).toBeInViewport({
      ratio: MOSTLY_SEEN,
    });
  });

  test("its panel passes axe, at rest and with the grid of balloons open", async ({ page }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openGame(page);
    const closed = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
    expect(closed.violations).toEqual([]);
    await page.keyboard.press("ArrowRight");
    const open = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
    expect(open.violations).toEqual([]);
  });

  for (const viewport of BALLOON_SCREENS) {
    const size = `${viewport.width}x${viewport.height}`;
    test(`nothing covers a balloon at ${size}, and its buttons can be reached`, async ({
      page,
    }) => {
      await seedSettings(page, { hints: false, motion: "reduce" });
      await openLunapark(page, viewport);
      await choose(page, "balloon");
      await expect.poll(() => activity(page), { timeout: WALK_TIMEOUT_MS }).toBe("playing");
      await expect(panel(page)).toBeVisible();
      // The camera glides to the stall's view first.
      await expect.poll(() => coveredBalloons(page), { timeout: WALK_TIMEOUT_MS }).toEqual([]);
      for (const button of [
        page.getByRole("button", { name: MUSIC_TEXT.mute }),
        page.getByRole("button", { name: SETTINGS_TEXT.openLabel }),
        toolsButton(page),
        page.getByRole("button", { name: BALLOON_TEXT.leaveLabel }),
      ]) {
        await button.click({ trial: true });
      }
      await panel(page).getByText(BALLOON_TEXT.untimed).click({ trial: true });
    });
  }

  test("at 200% text its panel and the buttons stay on the screen, labels uncut", async ({
    page,
  }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openLunapark(page, PHONE);
    await page.addStyleTag({ content: DOUBLE_TEXT });
    await expect(toolsButton(page)).toBeInViewport({ ratio: 1 });
    await choose(page, "balloon");
    await expect.poll(() => activity(page), { timeout: WALK_TIMEOUT_MS }).toBe("playing");
    await expect(panel(page)).toBeInViewport({ ratio: 1 });
    await expect(toolsButton(page)).toBeInViewport({ ratio: 1 });
    const cut = await panel(page).evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(cut).toBeLessThanOrEqual(0);
  });

  test("its panel stays on the screen at 400% zoom", async ({ page, isMobile }) => {
    test.skip(isMobile, "a desktop window, zoomed");
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openGame(page);
    await page.setViewportSize(ZOOMED_WINDOW);
    const first = page.getByRole("button", { name: balloonLabel(0, false) });
    await first.focus();
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(async () => (await panel(page).boundingBox())?.y ?? -1)
      .toBeGreaterThanOrEqual(0);
    await expect(page.getByRole("button", { name: balloonLabel(1, false) })).toBeInViewport({
      ratio: MOSTLY_SEEN,
    });
  });
});
