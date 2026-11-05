import { expect, test, type Page } from "@playwright/test";

import { INTERACTION } from "@/config/interaction";
import { HOUSES, type HouseId } from "@/config/routes";
import { WORLD_HOUSES } from "@/config/world";

const SCENE_TIMEOUT_MS = 120_000;
const WALK_TIMEOUT_MS = 90_000;
const VIEWPORT = { width: 1440, height: 900 } as const;
/** How near to the door-front point the character must end up. */
const DOOR_TOLERANCE_M = 0.5;
/** The title panel of the square (top left at 1440 x 900). */
const TITLE_PANEL = { x: 150, y: 75 } as const;
/** A door that is closing eases out; under a software renderer a frame can take a while. */
const DOOR_CLOSE_TIMEOUT_MS = 30_000;
const GROUND_CLICK = { x: 1000, y: 650 } as const;

async function openSquare(page: Page, viewport: { width: number; height: number } = VIEWPORT) {
  await page.setViewportSize(viewport);
  await page.goto("/");
  await page.waitForSelector('[data-scene-status="ready"]', {
    state: "attached",
    timeout: SCENE_TIMEOUT_MS,
  });
  await expect
    .poll(() => page.evaluate(() => window.__scene?.frames ?? 0), { timeout: SCENE_TIMEOUT_MS })
    .toBeGreaterThan(1);
}

type Probe = NonNullable<Window["__scene"]>;

/** Reads the scene probe (plain data) and picks from it in the test, so closures work. */
async function scene<T>(page: Page, read: (probe: Probe) => T): Promise<T> {
  const snapshot = await page.evaluate(() => structuredClone(window.__scene));
  if (!snapshot) throw new Error("the scene probe is missing");
  return read(snapshot);
}

/** Waits until the character stands at the open door of `id` and the entering overlay is up. */
async function expectEnteredAt(page: Page, id: HouseId) {
  await expect
    .poll(() => scene(page, (probe) => probe.phase), { timeout: WALK_TIMEOUT_MS })
    .toBe("entering");
  const door = WORLD_HOUSES[id].doorApproachPoint;
  const player = await scene(page, (probe) => probe.player);
  expect(Math.hypot(player.x - door.x, player.z - door.z)).toBeLessThan(DOOR_TOLERANCE_M);
  expect(await scene(page, (probe) => probe.doorOpen[id])).toBeGreaterThanOrEqual(
    INTERACTION.door.openedAt,
  );
  const house = HOUSES.find((candidate) => candidate.id === id);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByTestId("entering-route")).toHaveText(house?.href ?? "");
  // The other three doors stayed shut.
  for (const other of HOUSES) {
    if (other.id === id) continue;
    expect(await scene(page, (probe) => probe.doorOpen[other.id])).toBe(0);
  }
}

test.describe("every house and every bar entry leads the character to the right door", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);

  for (const house of HOUSES) {
    test(`${house.label}: the bar entry`, async ({ page }) => {
      await openSquare(page);
      await page.locator(`nav[aria-label="Sayfalar"] a[data-target="${house.id}"]`).click();
      await expectEnteredAt(page, house.id);
    });

    test(`${house.label}: the label above the roof`, async ({ page }) => {
      await openSquare(page);
      const label = page.locator(`a[data-house-label="${house.id}"]`);
      await expect(label).toBeVisible();
      await label.click();
      await expectEnteredAt(page, house.id);
    });

    test(`${house.label}: keyboard (Tab to the bar entry, Enter)`, async ({ page }) => {
      await openSquare(page);
      const entry = page.locator(`nav[aria-label="Sayfalar"] a[data-target="${house.id}"]`);
      await entry.focus();
      await expect(entry).toBeFocused();
      await entry.press("Enter");
      await expectEnteredAt(page, house.id);
    });

    test.describe(`${house.label}: the house itself`, () => {
      test.skip(({ isMobile }) => isMobile, "mouse only");

      for (const button of ["right", "left"] as const) {
        test(`a ${button} click on the walls`, async ({ page }) => {
          await openSquare(page);
          const at = await scene(page, (probe) => probe.houseScreen[house.id]);
          expect(at.visible).toBe(true);
          await page.mouse.click(at.x, at.y, { button });
          await expectEnteredAt(page, house.id);
        });
      }
    });
  }

  test("Ana Sayfa walks to the middle of the square and stays idle", async ({ page }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="cv"]').click();
    // At once, before the walk can end and the dialog (which covers the bar) opens.
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="home"]').click();
    await expect
      .poll(() => scene(page, (probe) => probe.phase), { timeout: WALK_TIMEOUT_MS })
      .toBe("idle");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

test.describe("hover and focus agree between the house, its label and the bar", () => {
  test.skip(({ isMobile }) => isMobile, "mouse only");

  test("pointing at a house lights it up everywhere and turns the cursor into a pointer", async ({
    page,
  }) => {
    await openSquare(page);
    const at = await scene(page, (probe) => probe.houseScreen.about);
    await page.mouse.move(at.x, at.y);

    await expect.poll(() => scene(page, (probe) => probe.highlighted)).toBe("about");
    await expect(page.locator('a[data-house-label="about"]')).toHaveAttribute(
      "data-highlighted",
      "true",
    );
    await expect(page.locator('nav[aria-label="Sayfalar"] a[data-target="about"]')).toHaveAttribute(
      "data-highlighted",
      "true",
    );
    expect(await page.locator("canvas").evaluate((canvas) => canvas.style.cursor)).toBe("pointer");

    await page.mouse.move(GROUND_CLICK.x, GROUND_CLICK.y);
    await expect.poll(() => scene(page, (probe) => probe.highlighted)).toBeNull();
    expect(await page.locator("canvas").evaluate((canvas) => canvas.style.cursor)).toBe("");
    await expect(page.locator('a[data-house-label="about"]')).toHaveAttribute(
      "data-highlighted",
      "false",
    );
  });

  test("hovering the bar entry or focusing the label lights the house in 3D", async ({ page }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="posts"]').hover();
    await expect.poll(() => scene(page, (probe) => probe.highlighted)).toBe("posts");
    await page.mouse.move(GROUND_CLICK.x, GROUND_CLICK.y);
    await expect.poll(() => scene(page, (probe) => probe.highlighted)).toBeNull();

    await page.locator('a[data-house-label="cv"]').focus();
    await expect.poll(() => scene(page, (probe) => probe.highlighted)).toBe("cv");
    await expect(page.locator('nav[aria-label="Sayfalar"] a[data-target="cv"]')).toHaveAttribute(
      "data-highlighted",
      "true",
    );
    await page.locator('a[data-house-label="cv"]').blur();
    await expect.poll(() => scene(page, (probe) => probe.highlighted)).toBeNull();
  });
});

test.describe("the entering overlay and the way back", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 2);

  test("Vazgeç closes the door again and the character walks on", async ({ page }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="about"]').click();
    await expectEnteredAt(page, "about");

    await page.getByRole("button", { name: "Vazgeç" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("idle");
    await expect
      .poll(() => scene(page, (probe) => probe.doorOpen.about), { timeout: DOOR_CLOSE_TIMEOUT_MS })
      .toBe(0);
  });

  test("Escape steps back too", async ({ page }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="cv"]').click();
    await expectEnteredAt(page, "cv");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("idle");
  });

  test("coming back from a page, the character stands in front of that house", async ({ page }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="posts"]').click();
    await expectEnteredAt(page, "posts");

    await page.getByRole("link", { name: "Sayfaya git" }).click();
    await expect(page).toHaveURL(/\/paylasimlar$/);
    await page.getByRole("link", { name: "Meydana Dön" }).click();
    await expect(page).toHaveURL(/\/$/);

    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("idle");
    await expect
      .poll(() => scene(page, (probe) => probe.frameloop), { timeout: SCENE_TIMEOUT_MS })
      .toBe("always");
    const door = WORLD_HOUSES.posts.doorApproachPoint;
    await expect
      .poll(async () => {
        const player = await scene(page, (probe) => probe.player);
        return Math.hypot(player.x - door.x, player.z - door.z);
      })
      .toBeLessThan(DOOR_TOLERANCE_M);
    await expect
      .poll(() => scene(page, (probe) => probe.doorOpen.posts), { timeout: DOOR_CLOSE_TIMEOUT_MS })
      .toBe(0);
  });

  test("opening a house page directly and then the square starts at that door", async ({
    page,
  }) => {
    await page.goto("/cv");
    await page
      .getByRole("link", { name: /Meydan/ })
      .first()
      .click();
    await page.waitForSelector('[data-scene-status="ready"]', {
      state: "attached",
      timeout: SCENE_TIMEOUT_MS,
    });
    await expect
      .poll(() => page.evaluate(() => window.__scene?.frames ?? 0), { timeout: SCENE_TIMEOUT_MS })
      .toBeGreaterThan(1);
    const door = WORLD_HOUSES.cv.doorApproachPoint;
    const player = await scene(page, (probe) => probe.player);
    expect(Math.hypot(player.x - door.x, player.z - door.z)).toBeLessThan(DOOR_TOLERANCE_M);
  });
});

test.describe("the control hint", () => {
  test("shows the right text for the device, then fades after the first walk command", async ({
    page,
    isMobile,
  }) => {
    test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);
    await openSquare(page, isMobile ? { width: 393, height: 727 } : VIEWPORT);
    const hint = page.getByTestId("control-hint");
    await expect(hint).toHaveText(isMobile ? "Dokun → Hedef seç" : "Sağ tık → Hedef seç");
    await expect(hint).toHaveAttribute("data-visible", "true");

    if (isMobile) {
      await page.touchscreen.tap(200, 400);
    } else {
      await page.mouse.click(GROUND_CLICK.x, GROUND_CLICK.y, { button: "right" });
    }
    await expect(hint).toHaveAttribute("data-visible", "false");
    expect(await scene(page, (probe) => probe.player.moves)).toBe(1);
  });

  test("fades by itself after ten seconds", async ({ page }) => {
    test.setTimeout(SCENE_TIMEOUT_MS + INTERACTION.hint.visibleMs * 3);
    await openSquare(page);
    const hint = page.getByTestId("control-hint");
    // (Whether it is still visible right now depends on how long a slow renderer needed to get ready;
    // the exact ten seconds are a unit test, ControlHint.test.tsx.)
    await expect(hint).toHaveAttribute("data-visible", "false", {
      timeout: INTERACTION.hint.visibleMs * 2,
    });
  });
});

test.describe("stage 5 follow-ups", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);
  test.skip(({ isMobile }) => isMobile, "mouse only");

  test("a right click on the title panel does not walk the character", async ({ page }) => {
    await openSquare(page);
    await page.mouse.click(TITLE_PANEL.x, TITLE_PANEL.y, { button: "right" });
    await page.waitForTimeout(400);
    expect(await scene(page, (probe) => probe.player.moves)).toBe(0);
    // The ground right next to the panel still works.
    await page.mouse.click(GROUND_CLICK.x, GROUND_CLICK.y, { button: "right" });
    await expect.poll(() => scene(page, (probe) => probe.player.moves)).toBe(1);
  });

  test("a click on a roof means the house, not the ground behind it", async ({ page }) => {
    await openSquare(page);
    const label = await scene(page, (probe) => probe.houseScreen.about);
    // Just above the walls' middle is the roof of the house straight ahead.
    await page.mouse.click(label.x, label.y - 90, { button: "right" });
    await expectEnteredAt(page, "about");
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);

  test("a bar entry goes straight to the door, which is open at once", async ({ page }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="contact"]').click();
    await expectEnteredAt(page, "contact");
    expect(await scene(page, (probe) => probe.player.moving)).toBe(false);
  });
});

test.describe("the 2D menu stays a menu when the scene does not run", () => {
  test("a click on a bar entry follows the link without a WebGL context", async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    await page.goto("/");
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="cv"]').click();
    await expect(page).toHaveURL(/\/cv$/);
  });

  test("a click with the control key is left to the browser (opens a new tab)", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "no modifier keys on a touch screen");
    test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);
    await openSquare(page);
    const popup = context.waitForEvent("page");
    await page
      .locator('nav[aria-label="Sayfalar"] a[data-target="cv"]')
      .click({ modifiers: ["Control"] });
    await (await popup).close();
    expect(await scene(page, (probe) => probe.phase)).toBe("idle");
  });
});
