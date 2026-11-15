import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { PAGE_CONTENT_ID } from "../src/config/site";

const MAIN_CONTENT_ID = "icerik";
/** A visually hidden (sr-only) element is 1px wide; a revealed skip link is much wider. */
const MIN_REVEALED_WIDTH_PX = 20;
/** The square's loading screen may take this long on a slow (software GL) machine. */
const SCENE_READY_TIMEOUT_MS = 120_000;

const PAGES = [
  { path: "/", heading: "Berkan Şahin" },
  { path: "/hakkimda", heading: "Hakkımda" },
  { path: "/cv", heading: "CV" },
  { path: "/paylasimlar", heading: "Paylaşımlar" },
  { path: "/paylasimlar/sitemiz-yayinda", heading: "3D Kişisel Portfolio Sitemiz Yayınlandı!" },
  { path: "/iletisim", heading: "İletişim" },
] as const;

test("developer-only /design-system answers 404 in a production build", async ({ request }) => {
  const response = await request.get("/design-system");

  expect(response.status()).toBe(404);
});

for (const { path, heading } of PAGES) {
  test.describe(`page ${path}`, () => {
    test("loads in Turkish with its heading and no console problems", async ({ page }) => {
      const problems: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error" || message.type() === "warning") {
          problems.push(`${message.type()}: ${message.text()}`);
        }
      });
      page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));

      await page.goto(path);

      await expect(page.locator("html")).toHaveAttribute("lang", "tr");
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      // "GL Driver Message" lines come from the software GL driver of headless runs, not our code.
      expect(problems.filter((problem) => !/GL Driver Message/i.test(problem))).toEqual([]);
    });

    test("has no axe violations", async ({ page }) => {
      await page.goto(path);

      const results = await new AxeBuilder({ page }).analyze();

      expect(results.violations).toEqual([]);
    });

    test("sends the security headers", async ({ request }) => {
      const response = await request.get(path);
      const headers = response.headers();

      expect(headers["x-content-type-options"]).toBe("nosniff");
      expect(headers["x-frame-options"]).toBe("DENY");
      expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(headers["permissions-policy"]).toContain("camera=()");
      expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
      expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
      expect(headers["content-security-policy-report-only"]).toContain("default-src 'self'");
      expect(headers["strict-transport-security"]).toContain("max-age=");
      expect(headers["x-powered-by"]).toBeUndefined();
    });

    test("skip link is first in tab order, becomes visible and moves focus to main", async ({
      page,
    }) => {
      await page.goto(path);
      // While the square's loading screen shows, the page behind it is inert on purpose (the keyboard
      // must not reach it), so the skip link is only reachable once loading is over.
      if (path === "/") {
        await page.waitForSelector('[data-scene-status="ready"]', {
          state: "attached",
          timeout: SCENE_READY_TIMEOUT_MS,
        });
      }
      await expect(page.locator(`#${PAGE_CONTENT_ID}`)).not.toHaveJSProperty("inert", true);

      await page.keyboard.press("Tab");
      const skipLink = page.getByRole("link", { name: "İçeriğe geç" });
      await expect(skipLink).toBeFocused();
      const box = await skipLink.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThan(MIN_REVEALED_WIDTH_PX);

      await page.keyboard.press("Enter");
      await expect(page.locator(`#${MAIN_CONTENT_ID}`)).toBeFocused();
    });
  });
}
