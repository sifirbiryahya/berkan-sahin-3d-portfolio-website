import { expect, test, type Page } from "@playwright/test";

import { MUSIC_TEXT } from "@/config/audio";

const DESKTOP = { width: 1440, height: 900 } as const;
const PHONE = { width: 390, height: 844 } as const;
const MENU = ["Hakkımda", "CV", "Paylaşımlar", "İletişim"] as const;

async function hasHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
}

for (const path of ["/hakkimda", "/cv"] as const) {
  test.describe(`interior page ${path}`, () => {
    test("has landmarks and exactly one h1", async ({ page }) => {
      await page.goto(path);

      await expect(page.getByRole("main")).toHaveCount(1);
      await expect(page.getByRole("navigation", { name: "Sayfalar" })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    });

    test("Tab reaches the skip link, the whole menu and then the page content", async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto(path);

      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "İçeriğe geç", exact: true })).toBeFocused();
      // The music switch and the gear come first (docs/adr/0018: audio that starts by itself is
      // stopped from one of the first stops of the page).
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: MUSIC_TEXT.mute })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Ayarlar" })).toBeFocused();
      for (const name of [...MENU, "Meydana Dön"]) {
        await page.keyboard.press("Tab");
        await expect(page.getByRole("link", { name, exact: true })).toBeFocused();
      }

      await page.keyboard.press("Tab");
      const next = page.locator(":focus");
      await expect(next).toHaveCount(1);
      await expect(next).not.toHaveAttribute("aria-label", "Sayfalar");
    });

    test("does not scroll horizontally on desktop or phone", async ({ page }) => {
      for (const viewport of [DESKTOP, PHONE]) {
        await page.setViewportSize(viewport);
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await hasHorizontalScroll(page)).toBe(false);
      }
    });
  });
}

test("menu navigates by keyboard and marks the current page", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/hakkimda");
  await expect(page.getByRole("link", { name: "Hakkımda" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  const cvLink = page.getByRole("link", { name: "CV", exact: true });
  await cvLink.focus();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/cv$/);
  await expect(page.getByRole("heading", { level: 1, name: "CV" })).toBeVisible();
  await expect(cvLink).toHaveAttribute("aria-current", "page");
  // The menu persists across navigations, so focus stays where the user was.
  await expect(cvLink).toBeFocused();
});

test("the menu is a sidebar on desktop and a bottom tab bar on a phone", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/cv");
  const desktopBox = await page.getByRole("navigation", { name: "Sayfalar" }).boundingBox();
  expect(desktopBox?.x ?? DESKTOP.width).toBeLessThan(DESKTOP.width / 4);
  expect(desktopBox?.height ?? 0).toBeGreaterThan(DESKTOP.height / 3);

  await page.setViewportSize(PHONE);
  const phoneBox = await page.getByRole("navigation", { name: "Sayfalar" }).boundingBox();
  expect((phoneBox?.y ?? 0) + (phoneBox?.height ?? 0)).toBeGreaterThan(PHONE.height - 20);
  expect(phoneBox?.width ?? 0).toBeGreaterThan(PHONE.width / 2);
});

test("'Daha Fazla' opens with the keyboard", async ({ page }) => {
  await page.goto("/hakkimda");
  const button = page.getByRole("button", { name: "Daha Fazla" });
  await expect(button).toHaveAttribute("aria-expanded", "false");

  await button.focus();
  await page.keyboard.press("Enter");

  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Bu bölümün metni henüz yazılmadı.")).toBeVisible();
});

test("the CV page holds real content and offers a working PDF download", async ({
  page,
  request,
}) => {
  await page.goto("/cv");

  await expect(page.getByText("Yer tutucu")).toHaveCount(0);
  await expect(page.getByText("Tersan Shipyard")).toBeVisible();
  const download = page.getByRole("link", { name: "CV'yi İndir" });
  const href = await download.getAttribute("href");
  expect(href).toBeTruthy();

  const response = await request.get(href ?? "");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
});

test("CV skills are grouped under headings and the contact details are links", async ({ page }) => {
  await page.goto("/cv");

  const skills = page.getByRole("region", { name: "Yetenekler" });
  await expect(skills.getByRole("heading", { level: 3 })).toHaveCount(6);
  await expect(skills.getByText("Docker", { exact: true })).toBeVisible();

  const contact = page.getByRole("region", { name: "İletişim" });
  await expect(contact.getByRole("link", { name: /@/ })).toHaveAttribute("href", /^mailto:/);
  await expect(contact.getByRole("link", { name: /^\+90/ })).toHaveAttribute(
    "href",
    "tel:+905418213640",
  );
});
