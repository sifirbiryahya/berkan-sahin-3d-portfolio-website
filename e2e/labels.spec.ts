import { expect, test } from "@playwright/test";

import { INTERACTION_TEXT } from "@/config/interaction";

import { SCENE_TIMEOUT_MS, WALK_TIMEOUT_MS, openSquare, scene } from "./helpers";

/** The arrow keys between the house labels of the square (stage 9, docs/adr/0012). */
test.describe("the arrow keys move between the house labels", () => {
  test.setTimeout(SCENE_TIMEOUT_MS + WALK_TIMEOUT_MS);
  test.skip(({ isMobile }) => isMobile, "keyboard");

  test("Left and Right go west to east, Home and End jump, Enter walks in, Esc cancels", async ({
    page,
  }) => {
    await openSquare(page);
    const label = (id: string) => page.locator(`a[data-house-label="${id}"]`);
    await label("cv").focus();

    await page.keyboard.press("ArrowRight");
    await expect(label("about")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(label("posts")).toBeFocused();
    await page.keyboard.press("End");
    await expect(label("contact")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(label("contact")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(label("cv")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(label("cv")).toBeFocused();
    // The house lights up with the focus, as it does with Tab.
    await expect.poll(() => scene(page, (probe) => probe.highlighted)).toBe("cv");

    // Enter follows the link: the character walks to the door of the chosen house; Esc stops it.
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("moving");
    await page.keyboard.press("Escape");
    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("idle");
    await expect(page).toHaveURL(/\/$/);
  });

  test("Tab goes through the plaques in the order of the picture, west to east", async ({
    page,
  }) => {
    await openSquare(page);
    const label = (id: string) => page.locator(`a[data-house-label="${id}"]`);
    await label("cv").focus();
    for (const id of ["about", "posts", "contact"]) {
      await page.keyboard.press("Tab");
      await expect(label(id)).toBeFocused();
    }
    await page.keyboard.press("Shift+Tab");
    await expect(label("posts")).toBeFocused();
  });

  test("the region tells a screen reader how the keys work", async ({ page }) => {
    await openSquare(page);
    const region = page.getByRole("navigation", { name: "Meydandaki evler" });
    await expect(region).toHaveAccessibleDescription(INTERACTION_TEXT.labelsKeys);
  });
});
