import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { HOUSES } from "@/config/routes";
import { TRANSITION } from "@/config/transition";
import { WORLD_HOUSES } from "@/config/world";

import {
  DOOR_TOLERANCE_M,
  SCENE_TIMEOUT_MS,
  SEQUENCE_TIMEOUT_MS,
  WALK_TIMEOUT_MS,
  barEntry,
  collectProblems,
  expectBackOnSquare,
  expectEntered,
  isFalling,
  isRealProblem,
  isRising,
  openSquare,
  scene,
  startSampler,
  stopSampler,
  veilDuring,
  veilOpacity,
} from "./helpers";

/**
 * The door transition between the square and the interior pages (docs/adr/0010), against the
 * production build: every house in and out, the browser's back and forward buttons, a direct URL,
 * a refresh, hurried double clicks, and the preferences and failures around them.
 */

const HISTORY_ENTRY = 1;
const LOADING_SCREEN_HOLD_MS = 1500;

function longestTask(tasks: number[]): number {
  return tasks.reduce((longest, task) => Math.max(longest, task), 0);
}

const historyLength = (page: Page) => page.evaluate(() => history.length);

function threeFiles(): string[] {
  const report = JSON.parse(
    readFileSync(path.join(process.cwd(), ".next", "three-chunks.json"), "utf8"),
  ) as { chunks: { file: string }[] };
  return report.chunks.map((chunk) => chunk.file);
}

/** The door sequence is about a second long: look for it often enough not to miss it. */
const ENTERING_POLL_MS = 20;

async function expectEnteringSoon(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__scene?.phase === "entering", undefined, {
    polling: ENTERING_POLL_MS,
    timeout: WALK_TIMEOUT_MS,
  });
}

test.describe("every house, in and out", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + SEQUENCE_TIMEOUT_MS * 4);

  for (const house of HOUSES) {
    test(`${house.label}: in through the door and out again, smoothly, with no console problem`, async ({
      page,
    }) => {
      const problems = collectProblems(page);
      await openSquare(page);

      await startSampler(page);
      await barEntry(page, house.id).click();
      await expectEntered(page, house.id);
      const entry = await stopSampler(page);

      // The camera went all the way to the door and the light covered the page before the push.
      expect(Math.max(...entry.samples.map((sample) => sample.dolly))).toBeGreaterThan(0.9);
      expect(Math.max(...entry.samples.map((sample) => sample.veil))).toBeGreaterThan(0.95);
      // The light rises, and after the page arrived it falls: never the other way round.
      expect(isRising(veilDuring(entry.samples, "enter/run"))).toBe(true);
      expect(isFalling(veilDuring(entry.samples, "enter/reveal"))).toBe(true);
      // The canvas stopped once the page was there, and draws nothing more.
      expect(await scene(page, (probe) => probe.frameloop)).toBe("never");

      await startSampler(page);
      await page.getByRole("link", { name: "Meydana Dön" }).click();
      await expectBackOnSquare(page, house.id);
      const exit = await stopSampler(page);

      expect(isRising(veilDuring(exit.samples, "exit/cover"))).toBe(true);
      expect(isFalling(veilDuring(exit.samples, "exit/reveal"))).toBe(true);
      expect(Math.max(...exit.samples.map((sample) => sample.dolly))).toBeGreaterThan(0.9);
      expect(exit.samples.at(-1)?.dolly).toBe(0);
      // Main-thread stalls are reported, not asserted: on a software renderer they say more about
      // the machine than about the page (docs/adr/0010 has the numbers from the measured runs).
      test.info().annotations.push({
        type: "longest main-thread task (ms)",
        description: String(Math.round(longestTask([...entry.longTasks, ...exit.longTasks]))),
      });
      expect(problems.filter(isRealProblem)).toEqual([]);
    });
  }

  test("all four houses one after the other in a single visit", async ({ page }) => {
    test.setTimeout(SCENE_TIMEOUT_MS + SEQUENCE_TIMEOUT_MS * HOUSES.length * 3);
    const problems = collectProblems(page);
    await openSquare(page);

    for (const house of HOUSES) {
      await barEntry(page, house.id).click();
      await expectEntered(page, house.id);
      await page.getByRole("link", { name: "Meydana Dön" }).click();
      await expectBackOnSquare(page, house.id);
    }
    expect(problems.filter(isRealProblem)).toEqual([]);
  });

  test("a click on the house itself and the plaque above another make the same trip", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the mouse path is covered in interaction.spec.ts");
    await openSquare(page);
    const at = await scene(page, (probe) => probe.houseScreen.about);
    await page.mouse.click(at.x, at.y, { button: "left" });
    await expectEntered(page, "about");
    await page.getByRole("link", { name: "Meydana Dön" }).click();
    await expectBackOnSquare(page, "about");

    await page.locator('a[data-house-label="posts"]').click();
    await expectEntered(page, "posts");
  });
});

test.describe("the browser's back and forward buttons", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + SEQUENCE_TIMEOUT_MS * 6);

  test("back from the interior page plays the exit; forward opens the page again, settled", async ({
    page,
  }) => {
    const problems = collectProblems(page);
    await openSquare(page);
    await barEntry(page, "cv").click();
    await expectEntered(page, "cv");

    await page.goBack();
    await expectBackOnSquare(page, "cv");

    await page.goForward();
    await expect(page).toHaveURL(/\/cv$/);
    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("inside");
    await expect.poll(() => veilOpacity(page)).toBe(0);
    await expect.poll(() => scene(page, (probe) => probe.sequence)).toBeNull();
    await expect(page.getByRole("heading", { level: 1, name: "CV" })).toBeVisible();

    // And the way out still works after all that.
    await page.getByRole("link", { name: "Meydana Dön" }).click();
    await expectBackOnSquare(page, "cv");
    expect(problems.filter(isRealProblem)).toEqual([]);
  });

  test("back while the door sequence runs abandons the entry and shows the page before", async ({
    page,
  }) => {
    const problems = collectProblems(page);
    // History: /cv, then the square. The entry into another house starts from there.
    await page.goto("/cv");
    await page.getByRole("link", { name: "Meydana Dön" }).click();
    await expectBackOnSquare(page, "cv");

    await barEntry(page, "about").click();
    await expectEnteringSoon(page);
    await page.goBack();

    await expect(page).toHaveURL(/\/cv$/);
    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("inside");
    await expect.poll(() => scene(page, (probe) => probe.sequence)).toBeNull();
    await expect.poll(() => veilOpacity(page)).toBe(0);
    // The push that was due never happens: still on /cv well after it would have been.
    await page.waitForTimeout(TRANSITION.enter.commitMs * 2);
    await expect(page).toHaveURL(/\/cv$/);
    expect(problems.filter(isRealProblem)).toEqual([]);
  });

  test("back during the exit's cover ends settled, whichever page the history gives back", async ({
    page,
  }) => {
    await openSquare(page);
    await barEntry(page, "posts").click();
    await expectEntered(page, "posts");
    await page.getByRole("link", { name: "Meydana Dön" }).click();
    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("exiting");
    await page.goBack();

    await expect
      .poll(() => scene(page, (probe) => probe.sequence), { timeout: SEQUENCE_TIMEOUT_MS })
      .toBeNull();
    await expect.poll(() => veilOpacity(page), { timeout: SEQUENCE_TIMEOUT_MS }).toBe(0);
    expect(["idle", "inside"]).toContain(await scene(page, (probe) => probe.phase));
  });
});

test.describe("a direct URL and a refresh", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + SEQUENCE_TIMEOUT_MS * 3);

  test("a direct visit loads no 3D; 'Meydana Dön' loads it behind a loading screen, then plays the exit", async ({
    page,
  }) => {
    const files = threeFiles();
    const problems = collectProblems(page);
    const requested = new Set<string>();
    page.on("request", (request) => {
      requested.add(new URL(request.url()).pathname.split("/").pop() ?? "");
    });
    // Hold the 3D chunk back for a moment so the loading screen is certain to be on show.
    await page.route("**/_next/static/**/*.js", async (route) => {
      const file = new URL(route.request().url()).pathname.split("/").pop() ?? "";
      if (files.includes(file)) {
        await new Promise((resolve) => setTimeout(resolve, LOADING_SCREEN_HOLD_MS));
      }
      await route.continue();
    });

    await page.goto("/hakkimda");
    await page.waitForLoadState("networkidle");
    for (const file of files) expect(requested.has(file)).toBe(false);
    expect(await page.evaluate(() => window.__scene)).toBeUndefined();

    await page.getByRole("link", { name: "Meydana Dön" }).click();
    await expect(page.getByRole("status")).toContainText("Meydan yükleniyor", {
      timeout: SEQUENCE_TIMEOUT_MS,
    });
    for (const file of files) expect(requested.has(file)).toBe(true);

    await expectBackOnSquare(page, "about");
    expect(problems.filter(isRealProblem)).toEqual([]);
  });

  test("refreshing an interior page keeps it as it is, and the way out still works", async ({
    page,
  }) => {
    await openSquare(page);
    await barEntry(page, "contact").click();
    await expectEntered(page, "contact");

    await page.reload();
    await expect(page).toHaveURL(/\/iletisim$/);
    expect(await page.evaluate(() => window.__scene)).toBeUndefined();
    expect(await veilOpacity(page)).toBe(0);

    await page.getByRole("link", { name: "Meydana Dön" }).click();
    await expectBackOnSquare(page, "contact");
  });

  test("refreshing the square in the middle of the entry gives a fresh, idle square", async ({
    page,
  }) => {
    await openSquare(page);
    await barEntry(page, "cv").click();
    await expectEnteringSoon(page);

    await page.reload();
    await openSquare(page);

    await expect(page).toHaveURL(/\/$/);
    expect(await scene(page, (probe) => probe.phase)).toBe("idle");
    expect(await scene(page, (probe) => probe.sequence)).toBeNull();
    expect(await veilOpacity(page)).toBe(0);
  });
});

test.describe("hurried clicks and cancelling", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + SEQUENCE_TIMEOUT_MS * 3);

  test("a double click on a bar entry makes one trip and one history entry", async ({ page }) => {
    await openSquare(page);
    const before = await historyLength(page);

    await barEntry(page, "cv").dblclick();
    await expectEntered(page, "cv");

    expect(await historyLength(page)).toBe(before + HISTORY_ENTRY);
  });

  test("a double click on 'Meydana Dön' makes one trip and one history entry", async ({ page }) => {
    await openSquare(page);
    await barEntry(page, "posts").click();
    await expectEntered(page, "posts");
    const before = await historyLength(page);

    await page.getByRole("link", { name: "Meydana Dön" }).dblclick();
    await expectBackOnSquare(page, "posts");

    expect(await historyLength(page)).toBe(before + HISTORY_ENTRY);
  });

  test("a second house chosen while walking redirects the walk to that house", async ({ page }) => {
    await openSquare(page);
    await barEntry(page, "cv").click();
    await barEntry(page, "contact").click();

    await expectEntered(page, "contact");
  });

  test("Escape and the Vazgeç button do nothing once the door sequence runs", async ({ page }) => {
    await openSquare(page);
    await barEntry(page, "cv").click();
    await expectEnteringSoon(page);
    await expect(page.getByRole("button", { name: /Vazgeç/ })).toHaveCount(0);

    await page.keyboard.press("Escape");

    await expectEntered(page, "cv");
  });

  test("the keyboard does the whole round trip: Enter on the bar, Enter on 'Meydana Dön'", async ({
    page,
  }) => {
    await openSquare(page);
    const entry = barEntry(page, "about");
    await entry.focus();
    await entry.press("Enter");
    await expectEntered(page, "about");
    // The page took the focus: Tab leads into it, not back to the square.
    await expect(page.locator("main#icerik")).toBeFocused();

    const back = page.getByRole("link", { name: "Meydana Dön" });
    await back.focus();
    await back.press("Enter");
    await expectBackOnSquare(page, "about");
    await expect(page.locator("main#icerik")).toBeFocused();
  });
});

test.describe("preferences and failures", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + SEQUENCE_TIMEOUT_MS * 3);

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("no dolly, no walking in or out: only a short crossfade through the light", async ({
      page,
    }) => {
      await openSquare(page);
      await startSampler(page);
      await barEntry(page, "cv").click();
      await expectEntered(page, "cv");
      await page.getByRole("link", { name: "Meydana Dön" }).click();
      await expectBackOnSquare(page, "cv");
      const { samples } = await stopSampler(page);

      expect(Math.max(...samples.map((sample) => sample.dolly))).toBe(0);
      const door = WORLD_HOUSES.cv.doorApproachPoint;
      const player = await scene(page, (probe) => probe.player);
      expect(Math.hypot(player.x - door.x, player.z - door.z)).toBeLessThan(DOOR_TOLERANCE_M);
    });

    test("a click on the ground places the character at once instead of walking", async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "mouse path");
      await openSquare(page);
      const start = await scene(page, (probe) => probe.player);

      await page.mouse.click(1000, 650, { button: "right" });

      await expect.poll(() => scene(page, (probe) => probe.player.moves)).toBe(1);
      const end = await scene(page, (probe) => probe.player);
      expect(end.moving).toBe(false);
      expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(1);
    });
  });

  test("without WebGL 'Meydana Dön' is a plain link: no light, straight to the 2D menu", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    await page.goto("/cv");

    await page.getByRole("link", { name: "Meydana Dön" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("navigation", { name: "Sayfalar" })).toBeVisible();
    await expect(page.locator('[data-testid="transition-veil"]')).toHaveAttribute(
      "data-active",
      "false",
    );
    expect(await veilOpacity(page)).toBe(0);
  });

  test("with the control key 'Meydana Dön' opens the plain link in a new tab", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "no modifier keys on a touch screen");
    await page.goto("/cv");
    const popup = context.waitForEvent("page");

    await page.getByRole("link", { name: "Meydana Dön" }).click({ modifiers: ["Control"] });

    await (await popup).close();
    await expect(page).toHaveURL(/\/cv$/);
    expect(await veilOpacity(page)).toBe(0);
  });
});
