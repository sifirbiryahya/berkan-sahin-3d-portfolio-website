import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { budgetDrawCalls, budgetTriangles } from "@/config/budget";
import { CAMERA } from "@/config/camera";
import { DISTRICT_LIST } from "@/config/districts";
import { STATION_IDS, stationById } from "@/config/gym";
import { ACTIVITY_TEXT, STAND_UP_TEXT, STATION_STILL_NOTE } from "@/config/usables";

import { SCENE_TIMEOUT_MS, WALK_TIMEOUT_MS, bar, openSquare, scene } from "./helpers";
import { AXE_TAGS, seedSettings } from "./settingsHelpers";

/**
 * The gym (stage 12D, docs/adr/0019; the real gym of stage 16): its stations can be used with the
 * mouse (a click walks the character there; it hangs from the bar, lies on a bench, stands under the
 * squat bar, sits at a machine or runs on the treadmill and repeats the exercise until it stands up)
 * and from the keyboard ("Aletler" in the bar, then "Kalk" or Escape). Under reduced motion the
 * character takes the station but does not repeat. The click points come from the scene probe (`life.usableScreen`).
 */

const districtButton = (page: Page) => bar(page).getByRole("button", { name: "Bölgeler" });
// Above the bar, beside "Kalk" (not in the bar: a seventh entry would not fit a phone).
const toolsButton = (page: Page) => page.getByRole("button", { name: "Aletler" });
const standUpButton = (page: Page) =>
  page.getByRole("button", { name: ACTIVITY_TEXT.standUpLabel });

/** Opens the square, waits for the districts and goes to the gym from the bar's list. */
async function openGym(page: Page, viewport?: { width: number; height: number }): Promise<void> {
  await openSquare(page, viewport);
  await expect
    .poll(() => scene(page, (probe) => probe.districtsBuilt), { timeout: SCENE_TIMEOUT_MS })
    .toBeGreaterThan(0);
  await districtButton(page).click();
  await bar(page).locator('[data-district="gym"]').click();
  await expect
    .poll(() => scene(page, (probe) => probe.player.district), { timeout: WALK_TIMEOUT_MS })
    .toBe("gym");
  // The district starts at the gate, the arrival lies 25 m further in: wait until it stands there.
  await expect
    .poll(() => scene(page, (probe) => probe.player.moving), { timeout: WALK_TIMEOUT_MS })
    .toBe(false);
}

/** Getting off a station takes a few seconds: the weight is put back, the body gets up and walks away. */
async function expectStanding(page: Page): Promise<void> {
  await expect
    .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
    .toBe("none");
}

/** Two readings of a click point closer than this (pixels) count as the camera having settled. */
const STEADY_PX = 1;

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

/** Clicks (or taps) a thing of the gym where the probe says it is on the screen. */
async function clickUsable(page: Page, id: string, isMobile: boolean): Promise<void> {
  const at = await steadyPoint(page, id);
  if (isMobile) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
}

/**
 * Opens "Aletler" from the keyboard and moves down the list to a thing by its `data-usable` (its
 * place is read from the list, so a new entry does not break the test).
 */
async function chooseFromList(page: Page, id: string): Promise<void> {
  const toggle = toolsButton(page);
  await expect(toggle).toBeVisible();
  await toggle.focus();
  await page.keyboard.press("Enter");
  const items = page.locator("[data-usable]");
  await expect(items.first()).toBeFocused();
  const ids = await items.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-usable")),
  );
  const index = ids.indexOf(id);
  expect(index, id).toBeGreaterThanOrEqual(0);
  for (let step = 0; step < index; step += 1) await page.keyboard.press("ArrowDown");
  await expect(page.locator(`[data-usable="${id}"]`)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(toggle).toBeFocused();
}

/** What the status says when a station is taken (the station's own words). */
function startTextOf(stationId: string): string {
  const station = stationById(stationId);
  if (!station) throw new Error(`no station ${stationId}`);
  return station.startText;
}

/** The real gym's stations tried with a click (stage 16E): free weights, a machine, the cardio. */
const CLICKED_STATIONS = [
  { id: STATION_IDS.squat, posture: "squat" },
  { id: STATION_IDS.latPulldown, posture: "latPulldown" },
  { id: STATION_IDS.treadmill, posture: "treadmill" },
] as const;

/** The probe samples the renderer's counters every 30 frames: after this many they are fresh. */
const FRESH_COUNTER_FRAMES = 60;

/** On a phone the body is at least this many times taller at a station than seen from the gate. */
const CLOSER_AT_LEAST = 3;

/** A phone's screen: without it `openSquare` opens a desktop window, also in the mobile project. */
const PHONE_SCREEN = { width: 390, height: 844 } as const;

test.describe("the gym on a phone", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 2);

  test("keeps the scene seen from the gym within the phone's budget", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the low tier's budget: phones");
    await openGym(page, PHONE_SCREEN);
    await expect
      .poll(() => scene(page, (probe) => probe.districtsBuilt), { timeout: SCENE_TIMEOUT_MS })
      .toBe(DISTRICT_LIST.length);
    const from = await scene(page, (probe) => probe.frames);
    await expect
      .poll(() => scene(page, (probe) => probe.frames), { timeout: SCENE_TIMEOUT_MS })
      .toBeGreaterThan(from + FRESH_COUNTER_FRAMES);
    // The square's small props are hidden from here (`referenceEye`): drawn, they broke this budget.
    expect(await scene(page, (probe) => probe.render.calls)).toBeLessThanOrEqual(
      budgetDrawCalls("low"),
    );
    expect(await scene(page, (probe) => probe.render.triangles)).toBeLessThanOrEqual(
      budgetTriangles("low"),
    );
  });

  test("the camera comes close at a station: in budget, the body and every button clear", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the closer camera is for narrow screens");
    await openGym(page, PHONE_SCREEN);
    const away = await scene(page, (probe) => probe.characterScreen.heightPx);
    await chooseFromList(page, STATION_IDS.benchPress);
    await expect
      .poll(() => scene(page, (probe) => probe.framing.fitScale), { timeout: WALK_TIMEOUT_MS })
      .toBeCloseTo(CAMERA.closeUp.stationMaxFitScale, 2);
    const from = await scene(page, (probe) => probe.frames);
    await expect
      .poll(() => scene(page, (probe) => probe.frames), { timeout: SCENE_TIMEOUT_MS })
      .toBeGreaterThan(from + FRESH_COUNTER_FRAMES);
    const { body, render } = await scene(page, (probe) => ({
      body: probe.characterScreen,
      render: probe.render,
    }));
    expect(body.heightPx).toBeGreaterThan(away * CLOSER_AT_LEAST);
    expect(render.calls).toBeLessThanOrEqual(budgetDrawCalls("low"));
    expect(render.triangles).toBeLessThanOrEqual(budgetTriangles("low"));

    // The name stands above "Kalk"; the group covers neither the body nor the corner buttons.
    const group = await page.locator("[data-activity-group]").boundingBox();
    const settings = await page.getByRole("button", { name: "Ayarlar" }).boundingBox();
    if (!group || !settings) throw new Error("the buttons are not on the screen");
    await expect(page.locator("[data-activity-name]")).toHaveText("Bench press");
    expect(body.y).toBeLessThan(group.y);
    expect(settings.y + settings.height).toBeLessThan(group.y);
  });
});

/** Screens the "Aletler" list must fit: a phone, the same one on its side, a tablet, a page at 400% zoom. */
const LIST_SCREENS = [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 768, height: 1024 },
  { width: 320, height: 256 },
] as const;
/** Lower than this the list may cover the corner buttons while it is open (there is no other room). */
const LOW_SCREEN_PX = 480;

test.describe("the gym's list while a station is in use", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 2);

  test("stays on the screen and clear of the corner buttons", async ({ page, isMobile }) => {
    test.skip(isMobile, "the sizes are set here: one project is enough");
    await seedSettings(page, { motion: "reduce" });
    await openGym(page);
    await chooseFromList(page, STATION_IDS.benchPress);
    await expect(page.locator("[data-activity-name]")).toBeVisible();
    for (const screen of LIST_SCREENS) {
      await page.setViewportSize(screen);
      await toolsButton(page).click();
      const list = page.getByRole("list", { name: ACTIVITY_TEXT.listLabel });
      await expect(list).toBeVisible();
      const top = await list.evaluate((node) => {
        const panel = node.parentElement;
        if (!panel) throw new Error("the list has no panel");
        return panel.getBoundingClientRect().top;
      });
      expect(top, `${screen.width}x${screen.height}`).toBeGreaterThanOrEqual(0);
      if (screen.height > LOW_SCREEN_PX) {
        const settings = await page.getByRole("button", { name: "Ayarlar" }).boundingBox();
        if (!settings) throw new Error("no settings button");
        expect(top, `${screen.width}x${screen.height}`).toBeGreaterThanOrEqual(
          settings.y + settings.height,
        );
      }
      await toolsButton(page).click();
      await expect(list).toBeHidden();
    }
  });
});

test.describe("the gym", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 3);

  test("a click on the pull-up bar: the character hangs, repeats and stands up with Kalk", async ({
    page,
    isMobile,
  }) => {
    await seedSettings(page, { hints: false });
    await openGym(page);
    await clickUsable(page, "pull-up", isMobile);
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("exercising");
    expect(await scene(page, (probe) => probe.life.station)).toBe("pull-up");
    expect(await scene(page, (probe) => probe.life.posture)).toBe("pullup");
    await expect(page.getByTestId("activity-status")).toHaveText("Barfikse asılındı.");
    // It goes on by itself: the repetitions count up.
    await expect
      .poll(() => scene(page, (probe) => probe.life.reps), { timeout: WALK_TIMEOUT_MS })
      .toBeGreaterThan(0);

    await expect(standUpButton(page)).toBeVisible();
    await standUpButton(page).click();
    await expectStanding(page);
    expect(await scene(page, (probe) => probe.life.posture)).toBe("stand");
    await expect(page.getByTestId("activity-status")).toHaveText(STAND_UP_TEXT);
  });

  test("a click on the sit-up bench: the character lies down and repeats", async ({
    page,
    isMobile,
  }) => {
    await seedSettings(page, { hints: false });
    await openGym(page);
    await clickUsable(page, "sit-up", isMobile);
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("exercising");
    expect(await scene(page, (probe) => probe.life.station)).toBe("sit-up");
    expect(await scene(page, (probe) => probe.life.posture)).toBe("situp");
    await expect(page.getByTestId("activity-status")).toHaveText("Mekik sehpasına yatıldı.");
    await expect
      .poll(() => scene(page, (probe) => probe.life.reps), { timeout: WALK_TIMEOUT_MS })
      .toBeGreaterThan(0);
  });

  for (const { id, posture } of CLICKED_STATIONS) {
    test(`a click on the ${id} station: the character takes it, repeats and stands up with Kalk`, async ({
      page,
      isMobile,
    }) => {
      await seedSettings(page, { hints: false });
      await openGym(page);
      await clickUsable(page, id, isMobile);
      await expect
        .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
        .toBe("exercising");
      expect(await scene(page, (probe) => probe.life.station)).toBe(id);
      expect(await scene(page, (probe) => probe.life.posture)).toBe(posture);
      await expect(page.getByTestId("activity-status")).toHaveText(startTextOf(id));
      // The repetitions (the treadmill's strides) count up by themselves.
      await expect
        .poll(() => scene(page, (probe) => probe.life.reps), { timeout: WALK_TIMEOUT_MS })
        .toBeGreaterThan(1);

      await expect(standUpButton(page)).toBeVisible();
      await standUpButton(page).click();
      await expectStanding(page);
      expect(await scene(page, (probe) => probe.life.posture)).toBe("stand");
      await expect(page.getByTestId("activity-status")).toHaveText(STAND_UP_TEXT);
    });
  }

  test("the keyboard: Aletler, Bench press, then Escape", async ({ page }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openGym(page);
    await chooseFromList(page, "bench-press");
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("exercising");
    expect(await scene(page, (probe) => probe.life.station)).toBe("bench-press");
    expect(await scene(page, (probe) => probe.life.posture)).toBe("benchPress");
    await expect(page.getByTestId("activity-status")).toHaveText(
      `Bench press sehpasına yatıldı. ${STATION_STILL_NOTE}`,
    );

    await page.keyboard.press("Escape");
    await expectStanding(page);
    await expect(page.getByTestId("activity-status")).toHaveText(STAND_UP_TEXT);
  });

  test("a bench on the sand seats the character from the keyboard, Kalk stands it up", async ({
    page,
  }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openGym(page);
    await chooseFromList(page, "gym-bench");
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("seated");
    expect(await scene(page, (probe) => probe.life.seat)).toMatch(/^gym-bench:/);
    await expect(standUpButton(page)).toBeVisible();
    await standUpButton(page).focus();
    await page.keyboard.press("Enter");
    await expectStanding(page);
  });

  test("under reduced motion the character takes the station but does not repeat", async ({
    page,
  }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openGym(page);
    await chooseFromList(page, "pull-up");
    await expect
      .poll(() => scene(page, (probe) => probe.life.activity), { timeout: WALK_TIMEOUT_MS })
      .toBe("exercising");
    expect(await scene(page, (probe) => probe.life.posture)).toBe("pullup");
    // Longer than a repetition takes: nothing moves.
    await page.waitForTimeout(3500);
    expect(await scene(page, (probe) => probe.life.activity)).toBe("exercising");
    expect(await scene(page, (probe) => probe.life.reps)).toBe(0);
  });

  test("the open list and the stand-up button pass axe while exercising", async ({ page }) => {
    await seedSettings(page, { hints: false, motion: "reduce" });
    await openGym(page);
    await toolsButton(page).click();
    const open = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
    expect(open.violations).toEqual([]);
    await page.locator('[data-usable="bench-press"]').click();
    await expect(standUpButton(page)).toBeVisible();
    const exercising = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
    expect(exercising.violations).toEqual([]);
  });
});
