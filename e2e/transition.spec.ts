import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { roomFor } from "@/config/interiorRooms";
import { HOUSES, type HouseId } from "@/config/routes";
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
  groundPoint,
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
import { seedSettings } from "./settingsHelpers";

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
      // The canvas stopped once the page was there, and draws nothing more; unless the house has a
      // walkable room (docs/adr/0013): then the same canvas goes on, drawing that room.
      const walkable = roomFor(house.id) !== null;
      expect(await scene(page, (probe) => probe.frameloop)).toBe(walkable ? "always" : "never");
      expect(await scene(page, (probe) => probe.view)).toBe(walkable ? "room" : "hidden");
      // Every house has one now: the door leads into the room, not to the 2D page.
      await expect(page.getByTestId("room-toolbar")).toHaveCount(walkable ? 1 : 0);
      if (walkable) await expect(page.getByTestId("interior-content")).toBeHidden();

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
    // The music streams on for minutes: with it the network never comes to rest.
    await seedSettings(page, { music: false });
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
    await expect(page.getByRole("status").filter({ hasText: "Meydan yükleniyor" })).toHaveCount(1, {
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

/** The camera is back at its follow position (the pull-back after the exit is over). */
const PULLED_BACK_DOLLY = 0.02;
/** Screen offset from the character to a free place on the plaza (right of it and a little below). */
const BESIDE_CHARACTER = { x: 280, y: 60 } as const;
const QUEUED_TEXT = "Hedef kaydedildi; yürüyüş birazdan başlayacak.";
const QUEUE_POLL_MS = 5;
const MIN_WALK_M = 1;

/** What the page looked like at one instant in which a request was waiting in the machine. */
interface QueuedSnapshot {
  kind: string;
  phase: string;
  moves: number;
  status: string;
}

interface QueueRecorderWindow {
  __queuedSnapshots?: QueuedSnapshot[];
}

/**
 * Records, from inside the page, what it looks like while a request waits in the machine. The wait
 * is brief (the tail of the exit) and a software renderer is slow: polling from the test would race it.
 */
async function recordQueue(page: Page): Promise<void> {
  await page.evaluate((pollMs) => {
    const snapshots: QueuedSnapshot[] = [];
    (window as unknown as QueueRecorderWindow).__queuedSnapshots = snapshots;
    setInterval(() => {
      const probe = window.__scene;
      if (!probe?.queued) return;
      snapshots.push({
        kind: probe.queued,
        phase: probe.phase,
        moves: probe.player.moves,
        status: document.querySelector('[data-testid="walk-status"]')?.textContent ?? "",
      });
    }, pollMs);
  }, QUEUE_POLL_MS);
}

const queuedSnapshots = (page: Page) =>
  page.evaluate(() => (window as unknown as QueueRecorderWindow).__queuedSnapshots ?? []);

/** Waits until a request of this kind has been seen waiting; returns everything recorded so far. */
async function expectQueued(page: Page, kind: string): Promise<QueuedSnapshot[]> {
  await expect
    .poll(async () => (await queuedSnapshots(page)).some((snapshot) => snapshot.kind === kind))
    .toBe(true);
  return queuedSnapshots(page);
}

/**
 * Enters `id`, leaves again and waits for the tail of the exit: the light has lifted enough to take
 * clicks (and, with `pulledBack`, the camera is back in its follow position) but the machine is
 * still `exiting`, so the character cannot walk yet.
 */
async function leaveAndWaitForTail(
  page: Page,
  id: HouseId,
  { pulledBack }: { pulledBack: boolean },
): Promise<void> {
  await barEntry(page, id).click();
  await expectEntered(page, id);
  await page.getByRole("link", { name: "Meydana Dön" }).click();
  await page.waitForFunction(
    (maxDolly) => {
      const probe = window.__scene;
      const veil = document.querySelector('[data-testid="transition-veil"]');
      return (
        probe?.phase === "exiting" &&
        probe.sequence?.stage === "reveal" &&
        veil?.getAttribute("data-blocking") === "false" &&
        (maxDolly === null || probe.dolly <= maxDolly)
      );
    },
    pulledBack ? PULLED_BACK_DOLLY : null,
    { polling: ENTERING_POLL_MS, timeout: SEQUENCE_TIMEOUT_MS },
  );
}

test.describe("a walk asked for while the exit is still running (docs/adr/0010)", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + SEQUENCE_TIMEOUT_MS * 4 + WALK_TIMEOUT_MS);

  test("a click on the ground is kept, and the character walks there as soon as the exit ends", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "right-click path; the touch path shares the same command");
    const problems = collectProblems(page);
    await openSquare(page);
    await recordQueue(page);
    await leaveAndWaitForTail(page, "about", { pulledBack: true });
    const before = await scene(page, (probe) => probe.player);

    // On the plaza right of and below the character (wherever it stands: it is at the door here, and
    // the named ground samples may be off the screen from there).
    const character = await scene(page, (probe) => probe.characterScreen);
    await page.mouse.click(character.x + BESIDE_CHARACTER.x, character.y + BESIDE_CHARACTER.y, {
      button: "right",
    });

    // The request was heard (the live region says so) and, as long as it waited, nothing walked.
    const waiting = await expectQueued(page, "ground");
    expect(waiting.some((snapshot) => snapshot.status === QUEUED_TEXT)).toBe(true);
    for (const snapshot of waiting) {
      expect(snapshot.phase).toBe("exiting");
      expect(snapshot.moves).toBe(before.moves);
    }

    // The exit ends, the request is used up and the walk begins: exactly one planned walk.
    await expect
      .poll(() => scene(page, (probe) => probe.player.moves), { timeout: SEQUENCE_TIMEOUT_MS })
      .toBe(before.moves + 1);
    await expect.poll(() => scene(page, (probe) => probe.queued)).toBeNull();
    await expect
      .poll(() => scene(page, (probe) => probe.phase), { timeout: WALK_TIMEOUT_MS })
      .toBe("idle");

    const end = await scene(page, (probe) => probe.player);
    expect(end.moving).toBe(false);
    expect(Math.hypot(end.x - end.targetX, end.z - end.targetZ)).toBeLessThan(DOOR_TOLERANCE_M);
    expect(Math.hypot(end.x - before.x, end.z - before.z)).toBeGreaterThan(MIN_WALK_M);
    expect(problems.filter(isRealProblem)).toEqual([]);
  });

  test("a bar link is kept too, and the character walks to that house and goes in afterwards", async ({
    page,
  }) => {
    const problems = collectProblems(page);
    await openSquare(page);
    await recordQueue(page);
    await leaveAndWaitForTail(page, "about", { pulledBack: false });
    const history = await historyLength(page);

    await barEntry(page, "contact").click();

    await expectQueued(page, "house");
    // The click did not navigate behind the machine's back.
    await expect(page).toHaveURL(/\/$/);
    expect(await historyLength(page)).toBe(history);

    await expectEntered(page, "contact");
    expect(await scene(page, (probe) => probe.queued)).toBeNull();
    expect(problems.filter(isRealProblem)).toEqual([]);
  });

  test("Escape during the tail drops the request; the exit ends and the character stays put", async ({
    page,
  }) => {
    await openSquare(page);
    await recordQueue(page);
    await leaveAndWaitForTail(page, "about", { pulledBack: false });
    const movesBefore = await scene(page, (probe) => probe.player.moves);

    await barEntry(page, "cv").click();
    await expectQueued(page, "house");
    await page.keyboard.press("Escape");

    await expect.poll(() => scene(page, (probe) => probe.queued)).toBeNull();
    await expect(page.getByTestId("walk-status")).toHaveText("");
    // The exit itself was not cancelled: it plays to the end on the same square.
    await expectBackOnSquare(page, "about");
    await page.waitForTimeout(TRANSITION.exit.doneMs);
    expect(await scene(page, (probe) => probe.phase)).toBe("idle");
    expect(await scene(page, (probe) => probe.player.moves)).toBe(movesBefore);
    await expect(page).toHaveURL(/\/$/);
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

      const plaza = await groundPoint(page, "plazaEast");
      await page.mouse.click(plaza.x, plaza.y, { button: "right" });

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
