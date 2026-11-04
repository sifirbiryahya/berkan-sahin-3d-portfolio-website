import { expect, test, type Page } from "@playwright/test";

const DESKTOP = { width: 1440, height: 900 } as const;
const PHONE = { width: 390, height: 844 } as const;

/** Newest first; the first three come from docs/design/04-paylasimlar-evi.jpg. */
const TITLES = [
  "Yeni Bir Başlangıç",
  "Doğa ve İnsan",
  "Teknoloji ve Gelecek",
  "Dağların Ardındaki Ufuk",
  "Kitap, Kahve ve Yavaş Akşamlar",
  "Gün Batımında Düşünceler",
] as const;

async function hasHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
}

test.describe("/paylasimlar", () => {
  test("lists six posts, newest first, with Turkish dates", async ({ page }) => {
    await page.goto("/paylasimlar");

    const cards = page.getByRole("list", { name: "Yazı listesi" }).getByRole("listitem");
    await expect(cards).toHaveCount(TITLES.length);
    await expect(cards.getByRole("heading", { level: 2 })).toHaveText([...TITLES]);
    await expect(cards.first().locator("time")).toHaveText("12 Nisan 2025");
    await expect(cards.nth(1).locator("time")).toHaveText("8 Nisan 2025");
  });

  test("uses three columns on desktop and one on a phone", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/paylasimlar");
    const firstRow = await page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { level: 2 }) })
      .evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)));
    expect(firstRow.slice(0, 3)).toEqual([firstRow[0], firstRow[0], firstRow[0]]);
    expect(firstRow[3]).toBeGreaterThan(firstRow[0] ?? 0);

    await page.setViewportSize(PHONE);
    const tops = await page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { level: 2 }) })
      .evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(tops.length);
  });

  test("scrolls inside the panel on desktop, not the page", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/paylasimlar");

    const scrolls = await page.getByRole("list", { name: "Yazı listesi" }).evaluate((list) => {
      const area = list.parentElement;
      return area ? area.scrollHeight > area.clientHeight : false;
    });
    expect(scrolls).toBe(true);
  });

  test("a card opens by keyboard", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/paylasimlar");

    await page.getByRole("link", { name: "Doğa ve İnsan" }).focus();
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/paylasimlar\/doga-ve-insan$/);
    await expect(page.getByRole("heading", { level: 1, name: "Doğa ve İnsan" })).toBeVisible();
  });

  test("does not scroll horizontally", async ({ page }) => {
    for (const viewport of [DESKTOP, PHONE]) {
      await page.setViewportSize(viewport);
      await page.goto("/paylasimlar");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await hasHorizontalScroll(page)).toBe(false);
    }
  });
});

test.describe("/paylasimlar/[slug]", () => {
  test("shows the post with meta, reading time and a back button", async ({ page }) => {
    await page.goto("/paylasimlar/doga-ve-insan");

    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.locator("article time")).toHaveText("8 Nisan 2025");
    await expect(page.getByText(/\d+ dk okuma/)).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Küçük bir yürüyüşün büyük etkisi" }),
    ).toBeVisible();

    await page.getByRole("main").getByRole("link", { name: "Paylaşımlar", exact: true }).click();
    await expect(page).toHaveURL(/\/paylasimlar$/);
  });

  test("links to the older and the newer post", async ({ page }) => {
    await page.goto("/paylasimlar/doga-ve-insan");

    const nav = page.getByRole("navigation", { name: "Yazılar arasında gezinme" });
    await expect(nav.getByRole("link", { name: /Önceki yazı/ })).toContainText(
      "Teknoloji ve Gelecek",
    );
    await expect(nav.getByRole("link", { name: /Sonraki yazı/ })).toContainText(
      "Yeni Bir Başlangıç",
    );

    await nav.getByRole("link", { name: /Sonraki yazı/ }).click();
    await expect(page).toHaveURL(/\/paylasimlar\/yeni-bir-baslangic$/);
  });

  test("the newest post has no 'next' and the oldest no 'previous'", async ({ page }) => {
    await page.goto("/paylasimlar/yeni-bir-baslangic");
    await expect(page.getByRole("link", { name: /Sonraki yazı/ })).toHaveCount(0);

    await page.goto("/paylasimlar/gun-batiminda-dusunceler");
    await expect(page.getByRole("link", { name: /Önceki yazı/ })).toHaveCount(0);
  });

  test("has its own title, description and Open Graph tags", async ({ page }) => {
    await page.goto("/paylasimlar/teknoloji-ve-gelecek");

    await expect(page).toHaveTitle(/Teknoloji ve Gelecek/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /yeni bir çağın kapısı/,
    );
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      /teknoloji-ve-gelecek\.jpg$/,
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/paylasimlar\/teknoloji-ve-gelecek$/,
    );
  });

  test("an unknown slug is a 404", async ({ request }) => {
    const response = await request.get("/paylasimlar/olmayan-yazi");

    expect(response.status()).toBe(404);
  });

  test("does not scroll horizontally", async ({ page }) => {
    for (const viewport of [DESKTOP, PHONE]) {
      await page.setViewportSize(viewport);
      await page.goto("/paylasimlar/kitap-kahve-ve-yavas-aksamlar");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await hasHorizontalScroll(page)).toBe(false);
    }
  });
});
