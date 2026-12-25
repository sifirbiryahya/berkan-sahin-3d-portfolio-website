import { expect, test, type Locator } from "@playwright/test";

import { MUSIC, MUSIC_TEXT } from "@/config/audio";
import { SETTINGS_STORAGE } from "@/config/settings";

import {
  DESKTOP,
  gearButton,
  openSettings,
  recordScripts,
  seedSettings,
  settingsDialog,
  storedSettings,
  threeChunkFiles,
} from "./settingsHelpers";

/**
 * Stage 9: the settings panel, the persisted preferences and simple mode. Everything here runs
 * on interior pages or in simple mode, so none of it waits for the 3D scene (and none of it
 * depends on the frame rate of a software renderer), except the one test that turns 3D back on.
 */

const SCENE_TIMEOUT_MS = 120_000;

/**
 * The radio buttons and switches are visually hidden inputs; a person presses their label.
 */
function labelOf(dialog: Locator, text: string): Locator {
  return dialog.locator("label").filter({ hasText: text });
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(DESKTOP);
});

test.describe("the settings dialog", () => {
  test("opens and closes with the keyboard and gives the focus back to the gear", async ({
    page,
  }) => {
    await page.goto("/cv");
    const gear = gearButton(page);

    await gear.focus();
    await page.keyboard.press("Enter");
    const dialog = settingsDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(gear).toHaveAttribute("aria-pressed", "true");
    // The dialog takes the focus; the page behind it is out of reach.
    await expect(dialog).toBeFocused();
    await expect(page.locator("#sayfa-icerigi")).toHaveJSProperty("inert", true);

    await page.keyboard.press("Escape");

    await expect(dialog).toBeHidden();
    await expect(gear).toBeFocused();
    await expect(gear).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#sayfa-icerigi")).toHaveJSProperty("inert", false);
  });

  test("keeps Tab inside while open", async ({ page }) => {
    await page.goto("/cv");
    const dialog = await openSettings(page);

    for (let step = 0; step < 14; step += 1) {
      await page.keyboard.press("Tab");
      const inside = await dialog.evaluate((element) => element.contains(document.activeElement));
      expect(inside, `Tab stop ${step + 1} left the dialog`).toBe(true);
    }
    for (let step = 0; step < 14; step += 1) {
      await page.keyboard.press("Shift+Tab");
      const inside = await dialog.evaluate((element) => element.contains(document.activeElement));
      expect(inside, `Shift+Tab stop ${step + 1} left the dialog`).toBe(true);
    }
  });

  test("closes with the Kapat button and with a click on the backdrop", async ({ page }) => {
    await page.goto("/cv");
    const dialog = await openSettings(page);

    await dialog.getByRole("button", { name: "Kapat" }).click();
    await expect(dialog).toBeHidden();
    await expect(gearButton(page)).toBeFocused();

    await openSettings(page);
    await page.mouse.click(4, 4);
    await expect(dialog).toBeHidden();
  });

  test("has the settings, the music on at its default volume among them", async ({ page }) => {
    await page.goto("/cv");
    const dialog = await openSettings(page);

    await expect(dialog.getByRole("group", { name: "Kalite" }).getByRole("radio")).toHaveCount(4);
    await expect(
      dialog.getByRole("group", { name: "Hareketi azalt" }).getByRole("radio"),
    ).toHaveCount(2);
    await expect(dialog.getByRole("switch", { name: "Basit mod" })).not.toBeChecked();
    await expect(dialog.getByRole("switch", { name: "Kontrol ipuçları" })).toBeChecked();
    await expect(dialog.getByRole("switch", { name: MUSIC_TEXT.label })).toBeChecked();
    await expect(dialog.getByRole("slider", { name: MUSIC_TEXT.volume })).toHaveValue(
      String(MUSIC.defaultVolume),
    );
  });

  test("turns the music off from the quick switch, sets its volume, and keeps both after a reload", async ({
    page,
  }) => {
    await page.goto("/cv");
    await page.getByRole("button", { name: MUSIC_TEXT.mute }).click();
    await expect(page.getByRole("button", { name: MUSIC_TEXT.unmute })).toBeVisible();

    const dialog = await openSettings(page);
    const music = dialog.getByRole("switch", { name: MUSIC_TEXT.label });
    const slider = dialog.getByRole("slider", { name: MUSIC_TEXT.volume });
    await expect(music).not.toBeChecked();
    await expect(slider).toBeDisabled();

    await music.focus();
    await page.keyboard.press("Space");
    await expect(music).toBeChecked();
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await expect(slider).toHaveValue(String(MUSIC.defaultVolume + MUSIC.volumeStep));

    await page.reload();
    await expect(page.getByRole("button", { name: MUSIC_TEXT.mute })).toBeVisible();
    const again = await openSettings(page);
    await expect(again.getByRole("slider", { name: MUSIC_TEXT.volume })).toHaveValue(
      String(MUSIC.defaultVolume + MUSIC.volumeStep),
    );
  });

  test("works by keyboard alone: arrows choose a quality, Space flips a switch", async ({
    page,
  }) => {
    await page.goto("/cv");
    const dialog = await openSettings(page);

    await dialog
      .getByRole("group", { name: "Kalite" })
      .getByRole("radio", { name: "Otomatik" })
      .focus();
    await page.keyboard.press("ArrowRight");
    await expect(dialog.getByRole("radio", { name: "Düşük" })).toBeChecked();

    await dialog.getByRole("switch", { name: "Kontrol ipuçları" }).focus();
    await page.keyboard.press("Space");
    await expect(dialog.getByRole("switch", { name: "Kontrol ipuçları" })).not.toBeChecked();
    expect(await storedSettings(page)).toMatchObject({
      version: SETTINGS_STORAGE.version,
      settings: { quality: "low", hints: false },
    });
  });
});

test.describe("persistence", () => {
  test("a choice survives a reload (and is saved under a versioned key)", async ({ page }) => {
    await page.goto("/cv");
    const dialog = await openSettings(page);
    await labelOf(dialog, "Yüksek").click();
    await labelOf(dialog, "Kontrol ipuçları").click();

    await page.reload();
    const reopened = await openSettings(page);

    await expect(reopened.getByRole("radio", { name: "Yüksek" })).toBeChecked();
    await expect(reopened.getByRole("switch", { name: "Kontrol ipuçları" })).not.toBeChecked();
    expect(SETTINGS_STORAGE.key).toContain("settings");
    expect(await storedSettings(page)).toEqual({
      version: SETTINGS_STORAGE.version,
      settings: {
        quality: "high",
        motion: "system",
        mode: "auto",
        hints: false,
        letterKeys: true,
        timeOfDay: "auto",
        music: true,
        musicVolume: MUSIC.defaultVolume,
      },
    });
  });

  test("corrupted or old saved data falls back to the defaults without breaking the page", async ({
    page,
  }) => {
    await page.addInitScript((key) => {
      window.localStorage.setItem(key, '{"version":0,"settings":"nope"');
    }, SETTINGS_STORAGE.key);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("/cv");
    const dialog = await openSettings(page);

    await expect(
      dialog.getByRole("group", { name: "Kalite" }).getByRole("radio", { name: "Otomatik" }),
    ).toBeChecked();
    expect(errors).toEqual([]);
  });

  test("works when storage is blocked: the choice lasts for the visit", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("denied", "SecurityError");
        },
      });
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("/cv");
    const dialog = await openSettings(page);
    await labelOf(dialog, "Düşük").click();

    await expect(dialog.getByRole("radio", { name: "Düşük" })).toBeChecked();
    expect(errors).toEqual([]);
  });
});

test.describe("hareketi azalt", () => {
  test("the switch puts data-motion=reduce on <html>, and it stays after a reload", async ({
    page,
  }) => {
    await page.goto("/cv");
    const html = page.locator("html");
    await expect(html).not.toHaveAttribute("data-motion", "reduce");
    const dialog = await openSettings(page);

    await labelOf(dialog, "Açık").click();
    await expect(html).toHaveAttribute("data-motion", "reduce");
    // The reduced-motion CSS is on: transitions collapse to (almost) nothing.
    const transitionSeconds = await gearButton(page).evaluate((element) =>
      parseFloat(getComputedStyle(element).transitionDuration),
    );
    expect(transitionSeconds).toBeLessThan(0.001);

    await page.reload();
    await expect(html).toHaveAttribute("data-motion", "reduce");

    const reopened = await openSettings(page);
    await labelOf(reopened, "Sistem").click();
    await expect(html).not.toHaveAttribute("data-motion", "reduce");
  });

  test("follows the operating system setting while the choice is 'Sistem'", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/cv");

    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
  });
});

test.describe("simple mode", () => {
  test("a saved simple mode shows the card list and never loads the 3D chunk or a canvas", async ({
    page,
  }) => {
    // The music streams on for minutes: with it the network never comes to rest.
    await seedSettings(page, { mode: "simple", music: false });
    const scripts = recordScripts(page);
    const textures: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/textures/")) textures.push(request.url());
    });

    await page.goto("/");
    await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    // No scene texture is fetched for nothing either (they are preloaded only once the decision is 3D).
    expect(textures).toEqual([]);

    const menu = page.getByRole("navigation", { name: "Sayfalar" });
    await expect(menu.getByRole("link")).toHaveCount(5);
    await expect(page.getByRole("heading", { name: "Basit mod" })).toBeVisible();
    // Neutral wording: nothing "could not be opened".
    await expect(page.getByText(/açılamadı/)).toHaveCount(0);
    await expect(page.locator("canvas")).toHaveCount(0);
    for (const file of threeChunkFiles()) expect(scripts.has(file)).toBe(false);
  });

  test("every page is reachable from the cards, with plain links", async ({ page }) => {
    await seedSettings(page, { mode: "simple" });
    await page.goto("/");
    const menu = page.getByRole("navigation", { name: "Sayfalar" });

    for (const [name, url] of [
      ["Hakkımda", /\/hakkimda$/],
      ["CV", /\/cv$/],
      ["Paylaşımlar", /\/paylasimlar$/],
      ["İletişim", /\/iletisim$/],
    ] as const) {
      await menu.getByRole("link", { name: new RegExp(name) }).click();
      await expect(page).toHaveURL(url);
      // Back to the square (plain link: no exit sequence, no scene).
      await page.getByRole("link", { name: "Meydana Dön" }).click();
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();
    }
  });

  test("turning 'Basit mod' on in an interior page, then going to the square, never downloads three", async ({
    page,
  }) => {
    // The music streams on for minutes: with it the network never comes to rest.
    await seedSettings(page, { music: false });
    const scripts = recordScripts(page);
    await page.goto("/cv");
    const dialog = await openSettings(page);
    await labelOf(dialog, "Basit mod").click();
    await dialog.getByRole("button", { name: "Kapat" }).click();

    await page.getByRole("link", { name: "Meydana Dön" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.locator("canvas")).toHaveCount(0);
    for (const file of threeChunkFiles()) expect(scripts.has(file)).toBe(false);
  });

  test("'3D'yi aç' saves mode 3d and starts the scene", async ({ page }) => {
    test.setTimeout(SCENE_TIMEOUT_MS * 2);
    await seedSettings(page, { mode: "simple" });
    const scripts = recordScripts(page);
    await page.goto("/");

    await page.getByRole("button", { name: "3D'yi aç" }).click();

    expect(await storedSettings(page)).toMatchObject({ settings: { mode: "3d" } });
    await expect(page.locator("canvas")).toHaveCount(1, { timeout: SCENE_TIMEOUT_MS });
    for (const file of threeChunkFiles()) expect(scripts.has(file)).toBe(true);
    await expect(page.getByRole("button", { name: "3D'yi aç" })).toHaveCount(0);

    await page.reload();
    await page.waitForSelector('[data-scene-status="ready"]', {
      state: "attached",
      timeout: SCENE_TIMEOUT_MS,
    });
    // The choice stuck: this time the scene starts without being asked.
    await expect(page.getByRole("button", { name: "3D'yi aç" })).toHaveCount(0);
  });

  test("switching 'Basit mod' off and closing the dialog under the loading screen keeps the focus on the gear", async ({
    page,
  }) => {
    test.setTimeout(SCENE_TIMEOUT_MS * 2);
    await seedSettings(page, { mode: "simple" });
    await page.goto("/");
    await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();

    const dialog = await openSettings(page);
    await labelOf(dialog, "Basit mod").click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // The scene loads (the loading screen holds the page), then the focus is where it was.
    await page.waitForSelector('[data-scene-status="ready"]', {
      state: "attached",
      timeout: SCENE_TIMEOUT_MS,
    });
    await expect(gearButton(page)).toBeFocused();
  });

  test("the gear is on the square in simple mode and opens the same dialog", async ({ page }) => {
    await seedSettings(page, { mode: "simple" });
    await page.goto("/");

    const dialog = await openSettings(page);

    await expect(dialog.getByRole("switch", { name: "Basit mod" })).toBeChecked();
    await labelOf(dialog, "Basit mod").click();
    // Off again: the 3D scene is requested (a canvas appears, the cards go away).
    await expect(page.locator("canvas")).toHaveCount(1, { timeout: SCENE_TIMEOUT_MS });
  });
});

test.describe("the loading screen on the first paint of '/'", () => {
  test("is part of the delivered HTML and hides the page behind it from the start", async ({
    request,
  }) => {
    const html = await (await request.get("/")).text();

    expect(html).toContain('data-testid="loading-overlay"');
    expect(html).toContain('data-shown="true"');
    // Interior pages carry no loading screen.
    expect(await (await request.get("/cv")).text()).not.toContain('data-testid="loading-overlay"');
  });

  test("without JavaScript it steps aside: the menu is visible and usable", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();

    await page.goto(`${baseURL}/`);

    await expect(page.getByRole("navigation", { name: "Sayfalar" })).toBeVisible();
    await expect(page.getByTestId("loading-overlay")).toBeHidden();
    await context.close();
  });
});
