import { expect, test } from "@playwright/test";

import { INTERACTION } from "@/config/interaction";
import { HOUSES } from "@/config/routes";
import { WORLD_HOUSES } from "@/config/world";

import {
  DOOR_CLOSE_TIMEOUT_MS,
  DOOR_TOLERANCE_M,
  SCENE_TIMEOUT_MS,
  VIEWPORT,
  WALK_TIMEOUT_MS,
  centerOf,
  expectBackOnSquare,
  expectEntered,
  groundPoint,
  openSquare,
  scene,
  veilOpacity,
  waitForDoorOpeningWhileWalking,
} from "./helpers";
import { gearButton, openSettings } from "./settingsHelpers";

/** How far a door must have swung open for the test to count the door as "opened". */
const DOOR_OPENING_MIN = 0.2;

/** The title panel of the square (top left): the first block of the page header. */
const TITLE_PANEL = "main > header > *";

test.describe("every house and every bar entry leads the character to the right door", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);

  for (const house of HOUSES) {
    test(`${house.label}: the bar entry`, async ({ page }) => {
      await openSquare(page);
      await page.locator(`nav[aria-label="Sayfalar"] a[data-target="${house.id}"]`).click();
      await expectEntered(page, house.id);
    });

    test(`${house.label}: the label above the roof`, async ({ page }) => {
      await openSquare(page);
      const label = page.locator(`a[data-house-label="${house.id}"]`);
      await expect(label).toBeVisible();
      await label.click();
      await expectEntered(page, house.id);
    });

    test(`${house.label}: keyboard (Tab to the bar entry, Enter)`, async ({ page }) => {
      await openSquare(page);
      const entry = page.locator(`nav[aria-label="Sayfalar"] a[data-target="${house.id}"]`);
      await entry.focus();
      await expect(entry).toBeFocused();
      await entry.press("Enter");
      await expectEntered(page, house.id);
    });

    test.describe(`${house.label}: the house itself`, () => {
      test.skip(({ isMobile }) => isMobile, "mouse only");

      for (const button of ["right", "left"] as const) {
        test(`a ${button} click on the walls`, async ({ page }) => {
          await openSquare(page);
          const at = await scene(page, (probe) => probe.houseScreen[house.id]);
          expect(at.visible).toBe(true);
          await page.mouse.click(at.x, at.y, { button });
          await expectEntered(page, house.id);
        });
      }
    });
  }

  test("Ana Sayfa walks to the middle of the square and stays idle", async ({ page }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="cv"]').click();
    // At once, before the walk can end and the door sequence (which covers the bar) starts.
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="home"]').click();
    await expect
      .poll(() => scene(page, (probe) => probe.phase), { timeout: WALK_TIMEOUT_MS })
      .toBe("idle");
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe("hover and focus agree between the house, its label and the bar", () => {
  test.skip(({ isMobile }) => isMobile, "mouse only");
  // The scene alone takes a good part of the default 30 s on a software renderer.
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);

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

    const ground = await groundPoint(page, "plazaEast");
    await page.mouse.move(ground.x, ground.y);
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
    const ground = await groundPoint(page, "plazaEast");
    await page.mouse.move(ground.x, ground.y);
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

test.describe("cancelling before the sequence and the way back", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS * 2);

  test("Vazgeç stops the walk to a house, and the character stays on the square", async ({
    page,
  }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="about"]').click();
    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("moving");

    await page.getByRole("button", { name: /Vazgeç/ }).click();

    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("idle");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: /Vazgeç/ })).toHaveCount(0);
  });

  test("Escape with the settings dialog open closes the dialog and leaves the walk going", async ({
    page,
  }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="cv"]').click();
    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("moving");

    const dialog = await openSettings(page);
    await page.keyboard.press("Escape");

    await expect(dialog).toBeHidden();
    await expect(gearButton(page)).toBeFocused();
    // Still walking (or already at the door): the Escape was the dialog's, not the walk's.
    expect(await scene(page, (probe) => probe.phase)).toMatch(/^(moving|approachingDoor)$/);
    await expect(page.getByRole("button", { name: /Vazgeç/ })).toBeVisible();
    // A second Escape, with the dialog gone, does stop it.
    await page.keyboard.press("Escape");
    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("idle");
  });

  test("Escape stops the walk too, and the door that opened closes again", async ({ page }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="cv"]').click();
    // The door starts to open about 1.5 s before the character arrives and the door sequence
    // begins (and from then on Escape does nothing): react in the frame it opens, not at the next
    // sample of a poll, which can come a second late.
    await waitForDoorOpeningWhileWalking(page, "cv", DOOR_OPENING_MIN);

    await page.keyboard.press("Escape");

    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("idle");
    await expect
      .poll(() => scene(page, (probe) => probe.doorOpen.cv), { timeout: DOOR_CLOSE_TIMEOUT_MS })
      .toBe(0);
    await expect(page).toHaveURL(/\/$/);
  });

  test("coming back from a page, the character stands in front of that house", async ({ page }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="posts"]').click();
    await expectEntered(page, "posts");

    await page.getByRole("link", { name: "Meydana Dön" }).click();

    await expectBackOnSquare(page, "posts");
  });

  test("opening a house page directly and then the square starts at that door", async ({
    page,
  }) => {
    await page.goto("/cv");
    await page
      .getByRole("link", { name: /Meydan/ })
      .first()
      .click();
    await expectBackOnSquare(page, "cv");
    const door = WORLD_HOUSES.cv.doorApproachPoint;
    const player = await scene(page, (probe) => probe.player);
    expect(Math.hypot(player.x - door.x, player.z - door.z)).toBeLessThan(DOOR_TOLERANCE_M);
    expect(await veilOpacity(page)).toBe(0);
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

    const ground = await groundPoint(page, "plazaEast");
    if (isMobile) {
      await page.touchscreen.tap(ground.x, ground.y);
    } else {
      await page.mouse.click(ground.x, ground.y, { button: "right" });
    }
    await expect(hint).toHaveAttribute("data-visible", "false");
    // The hint goes with the tap; the count is published by the next frame.
    await expect.poll(() => scene(page, (probe) => probe.player.moves)).toBe(1);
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
    const panel = await centerOf(page.locator(TITLE_PANEL));
    await page.mouse.click(panel.x, panel.y, { button: "right" });
    // The ground away from the panel still works. Commands are handled in order, so a count of
    // exactly 1 after it proves the click on the panel walked nowhere.
    const ground = await groundPoint(page, "plazaEast");
    await page.mouse.click(ground.x, ground.y, { button: "right" });
    await expect.poll(() => scene(page, (probe) => probe.player.moves)).toBe(1);
  });

  test("a click on a roof means the house, not the ground behind it", async ({ page }) => {
    await openSquare(page);
    const label = await scene(page, (probe) => probe.houseScreen.about);
    // Half way from the walls' middle up to the top of its click volume is the roof of the house
    // straight ahead, however far the camera stands (no fixed pixel offset).
    await page.mouse.click(label.x, label.y - (label.y - label.top) / 2, { button: "right" });
    await expectEntered(page, "about");
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);

  test("a bar entry goes straight to the door, which is open at once", async ({ page }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="contact"]').click();
    await expectEntered(page, "contact");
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
