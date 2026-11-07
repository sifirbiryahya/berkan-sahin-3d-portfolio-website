import { expect, test } from "@playwright/test";

import { LOADING_GIVE_UP_S } from "@/config/scene";

/**
 * The server-rendered loading screen of "/" hides the page behind it until scripts lift it. If the
 * scripts never arrive, a CSS-only timer must make the page usable (docs/adr/0012), and the gear,
 * a script-only control, must not stand there dead.
 */

/** The real timer is `LOADING_GIVE_UP_S`; the test shortens it through the custom property. */
const SHORT_GIVE_UP_S = 2;
const GIVE_UP_TIMEOUT_MS = (SHORT_GIVE_UP_S + 10) * 1000;

test.describe("the loading screen when the scripts never arrive", () => {
  test("the CSS timer lifts the screen and the page content becomes visible and usable", async ({
    page,
  }) => {
    expect(LOADING_GIVE_UP_S).toBeGreaterThan(0);
    await page.route("**/_next/static/**/*.js", (route) => route.abort());
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.addStyleTag({ content: `:root{--loading-give-up:${SHORT_GIVE_UP_S}s !important}` });

    const overlay = page.locator("[data-loading-overlay]");
    const heading = page.getByRole("heading", { level: 1 });
    const menu = page.getByRole("navigation", { name: "Sayfalar" });
    // Nothing hydrates here, so the timer is the only thing that can end the wait.
    await expect(overlay).toBeVisible();
    await expect(overlay).not.toHaveAttribute("data-js");
    await expect(heading).toBeHidden();

    await expect(heading).toBeVisible({ timeout: GIVE_UP_TIMEOUT_MS });
    await expect(overlay).toBeHidden();
    // The links of the menu are plain links: they work without scripts.
    await expect(menu.getByRole("link", { name: /^CV/ })).toBeVisible();
    // The gear needs scripts: it is not offered.
    await expect(page.getByRole("button", { name: "Ayarlar" })).toHaveCount(0);
  });

  test.describe("with JavaScript turned off", () => {
    test.use({ javaScriptEnabled: false });

    test("the page is visible at once and there is no gear", async ({ page }) => {
      await page.goto("/");

      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("[data-loading-overlay]")).toBeHidden();
      await expect(page.getByRole("button", { name: "Ayarlar" })).toHaveCount(0);
    });
  });
});
