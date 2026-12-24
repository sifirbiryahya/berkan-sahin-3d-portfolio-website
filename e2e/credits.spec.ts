import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { ROUTES } from "@/config/routes";
import { CREDIT_GROUPS, modelCreditsPage } from "@/content/modelCredits";

import { AXE_TAGS } from "./settingsHelpers";

/** The model credits stand under a heading per part of the site (stage 19). */
test("/kaynaklar lists the models under Spor salonu and Lunapark", async ({ page }) => {
  await page.goto(ROUTES.credits);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(modelCreditsPage.heading);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    CREDIT_GROUPS.map((group) => group.heading),
  );
  for (const { heading } of CREDIT_GROUPS) {
    await expect(page.getByRole("list", { name: heading }).getByRole("listitem")).not.toHaveCount(
      0,
    );
  }
  const axe = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
  expect(axe.violations).toEqual([]);
});
