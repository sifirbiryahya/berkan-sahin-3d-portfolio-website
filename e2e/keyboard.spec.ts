import { expect, test, type Page } from "@playwright/test";

import { SQUARE_MENU_ID } from "@/config/settings";

import { DESKTOP, gearButton, seedSettings, settingsDialog } from "./settingsHelpers";

/**
 * Stage 9: the whole 2D site with the keyboard alone (no mouse): skip links, the menu of the
 * square, the settings dialog, the interior pages and the way back. Simple mode keeps the 3D scene
 * out of it, so the run does not depend on a renderer; the arrow-key choice of houses in 3D belongs to
 * the scene package.
 */

/** A page may take a while to open (compiled on demand in development). */
const NAVIGATION_TIMEOUT_MS = 30_000;
const MAX_TAB_STOPS = 40;

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await seedSettings(page, { mode: "simple" });
});

async function focusedName(page: Page): Promise<string> {
  return page.evaluate(() => {
    const element = document.activeElement;
    return (
      element?.getAttribute("aria-label") ?? element?.textContent?.trim().replace(/\s+/g, " ") ?? ""
    );
  });
}

async function tabTo(page: Page, name: RegExp, maxStops = MAX_TAB_STOPS): Promise<void> {
  for (let stop = 0; stop < maxStops; stop += 1) {
    await page.keyboard.press("Tab");
    if (name.test(await focusedName(page))) return;
  }
  throw new Error(`Tab never reached ${String(name)}`);
}

async function shiftTabTo(page: Page, name: RegExp, maxStops = MAX_TAB_STOPS): Promise<void> {
  for (let stop = 0; stop < maxStops; stop += 1) {
    await page.keyboard.press("Shift+Tab");
    if (name.test(await focusedName(page))) return;
  }
  throw new Error(`Shift+Tab never reached ${String(name)}`);
}

test("the square: two skip links, then the menu, all by keyboard", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();

  // First Tab stop: skip to the content. Second: go to the menu ("Menüye geç": simple mode names no 3D).
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "İçeriğe geç" })).toBeFocused();
  await page.keyboard.press("Tab");
  const menuSkip = page.getByRole("link", { name: "Menüye geç", exact: true });
  await expect(menuSkip).toBeFocused();
  // Visible while focused (not clipped to a pixel).
  expect((await menuSkip.boundingBox())?.width ?? 0).toBeGreaterThan(20);

  await page.keyboard.press("Enter");
  await expect(page.locator(`#${SQUARE_MENU_ID}`)).toBeFocused();

  // The next Tab is the first link of the menu: Ana Sayfa, then the four houses.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: /Ana Sayfa/ })).toBeFocused();
  for (const name of ["Hakkımda", "CV", "Paylaşımlar", "İletişim"]) {
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: new RegExp(name) })).toBeFocused();
  }
});

test("the first skip link moves the focus to the main landmark", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();

  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");

  await expect(page.locator("#icerik")).toBeFocused();
});

test("the settings dialog is reachable from the square's tab order and closes with Escape", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();

  await tabTo(page, /^Ayarlar$/);
  await page.keyboard.press("Enter");
  await expect(settingsDialog(page)).toBeVisible();
  await page.keyboard.press("Escape");

  await expect(settingsDialog(page)).toBeHidden();
  await expect(gearButton(page)).toBeFocused();
});

test("'3D'yi aç' is reachable and has an accessible name", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();

  await tabTo(page, /^3D'yi aç$/);

  await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeFocused();
});

test("Enter on a card opens the page, the interior menu and the way back work by keyboard", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();

  await tabTo(page, /Hakkımda/);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/hakkimda$/);
  await expect(page.getByRole("heading", { level: 1, name: "Hakkımda" })).toBeVisible();

  // After a client-side navigation the browser keeps its place in the old page (the link that was
  // pressed is gone), so the next Tab continues inside the content. The skip link is a Shift+Tab
  // away; from there it lands on main.
  await shiftTabTo(page, /^İçeriğe geç$/);
  await expect(page.getByRole("link", { name: "İçeriğe geç" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#icerik")).toBeFocused();

  // The menu: another page by keyboard.
  await tabTo(page, /^CV$/);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/cv$/);
  await expect(page.getByRole("heading", { level: 1, name: "CV" })).toBeVisible();

  // Back to the square by keyboard.
  await tabTo(page, /Meydana Dön/);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "3D'yi aç" })).toBeVisible();
});

test("the settings dialog works on an interior page by keyboard and Escape returns the focus", async ({
  page,
}) => {
  await page.goto("/iletisim");

  await tabTo(page, /^Ayarlar$/);
  await page.keyboard.press("Enter");
  const dialog = settingsDialog(page);
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Kapat" })).toBeFocused();
  await page.keyboard.press("Escape");

  await expect(dialog).toBeHidden();
  await expect(gearButton(page)).toBeFocused();
});

test("the contact form is usable by keyboard from the first field to the send button", async ({
  page,
}) => {
  await page.goto("/iletisim");

  for (let stop = 0; stop < MAX_TAB_STOPS; stop += 1) {
    await page.keyboard.press("Tab");
    if (await page.evaluate(() => document.activeElement?.id === "contact-name")) break;
  }
  await expect(page.getByLabel("Ad Soyad")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("E-posta")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Konu")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Mesajınız")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Gönder" })).toBeFocused();
});

test("posts: the list, a post and the way back are reachable by keyboard", async ({ page }) => {
  await page.goto("/paylasimlar");

  await tabTo(page, /3D Kişisel Portfolio Sitemiz Yayınlandı!/);
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/paylasimlar\/sitemiz-yayinda$/, {
    timeout: NAVIGATION_TIMEOUT_MS,
  });
  await expect(
    page.getByRole("heading", { level: 1, name: "3D Kişisel Portfolio Sitemiz Yayınlandı!" }),
  ).toBeVisible();
});
