import { expect, test, type Page } from "@playwright/test";

import { seedSettings } from "./settingsHelpers";

const DESKTOP = { width: 1440, height: 900 } as const;
const PHONE = { width: 390, height: 844 } as const;

/** Pinned first (the launch post), then newest first. */
const TITLES = [
  "3D Kişisel Portfolio Sitemiz Yayınlandı!",
  "Ev Gençleri Yönetim Birliği",
  "Ksante Efsane",
] as const;

const LAUNCH = { slug: "sitemiz-yayinda", title: TITLES[0], date: "15 Kasım 2026" } as const;
const UNION = {
  slug: "ev-gencleri-yonetim-birligi",
  title: TITLES[1],
  date: "15 Kasım 2026",
} as const;
const VIDEO_POST = { slug: "ksante-efsane", title: TITLES[2], date: "3 Şubat 2026" } as const;

async function hasHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
}

test.describe("/paylasimlar", () => {
  test("lists the three posts, the pinned one first, with Turkish dates", async ({ page }) => {
    await page.goto("/paylasimlar");

    const cards = page.getByRole("list", { name: "Yazı listesi" }).getByRole("listitem");
    await expect(cards).toHaveCount(TITLES.length);
    await expect(cards.getByRole("heading", { level: 2 })).toHaveText([...TITLES]);
    await expect(cards.nth(0).locator("time")).toHaveText(LAUNCH.date);
    await expect(cards.nth(1).locator("time")).toHaveText(UNION.date);
    await expect(cards.nth(2).locator("time")).toHaveText(VIDEO_POST.date);
  });

  test("only the video post's card carries the Video badge", async ({ page }) => {
    await page.goto("/paylasimlar");

    const cards = page.getByRole("list", { name: "Yazı listesi" }).getByRole("listitem");
    await expect(cards.filter({ hasText: "Video" })).toHaveCount(1);
    await expect(cards.nth(2)).toContainText("Video");
    await expect(cards.nth(0)).not.toContainText("Video");
  });

  test("uses three columns on desktop and one on a phone", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/paylasimlar");
    const topsOf = () =>
      page
        .getByRole("listitem")
        .filter({ has: page.getByRole("heading", { level: 2 }) })
        .evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)));

    // Three cards fill exactly one row of the three-column grid.
    const row = await topsOf();
    expect(row).toHaveLength(TITLES.length);
    expect(new Set(row).size).toBe(1);

    await page.setViewportSize(PHONE);
    const tops = await topsOf();
    expect(new Set(tops).size).toBe(tops.length);
  });

  test("a card opens by keyboard", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/paylasimlar");

    await page.getByRole("link", { name: UNION.title }).focus();
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(new RegExp(`/paylasimlar/${UNION.slug}$`));
    await expect(page.getByRole("heading", { level: 1, name: UNION.title })).toBeVisible();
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
    await page.goto(`/paylasimlar/${LAUNCH.slug}`);

    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.locator("article time")).toHaveText(LAUNCH.date);
    await expect(page.getByText(/\d+ dk okuma/)).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Nasıl gezilir?" })).toBeVisible();

    await page.getByRole("main").getByRole("link", { name: "Paylaşımlar", exact: true }).click();
    await expect(page).toHaveURL(/\/paylasimlar$/);
  });

  test("shows the cover and the gallery photo of the Ev Gençleri post", async ({ page }) => {
    await page.goto(`/paylasimlar/${UNION.slug}`);

    await expect(page.getByRole("img", { name: /Başkan yazılı masanın başında/ })).toBeVisible();
    const gallery = page.getByRole("list", { name: "Fotoğraflar" });
    await expect(gallery.getByRole("listitem")).toHaveCount(1);
    await expect(gallery.getByRole("img", { name: /önümde oturan üç arkadaşımla/ })).toBeVisible();
  });

  test("a post without a gallery has no photo list", async ({ page }) => {
    await page.goto(`/paylasimlar/${LAUNCH.slug}`);

    await expect(page.getByRole("list", { name: "Fotoğraflar" })).toHaveCount(0);
  });

  test("the video post has a labelled video player", async ({ page }) => {
    await page.goto(`/paylasimlar/${VIDEO_POST.slug}`);

    const video = page.locator("article video[controls]");
    await expect(video).toHaveCount(1);
    await expect(video).toHaveAttribute(
      "aria-label",
      "League of Legends oyunundan K'Sante ile oynanan kısa bir maç klibi",
    );
    await expect(video).toHaveAttribute("src", /ksante-efsane\.mp4$/);
    // A cover stands in until Play, so none of the video is fetched before that.
    await expect(video).toHaveAttribute("poster", /ksante-efsane\.jpg$/);
    await expect(video).toHaveAttribute("preload", "none");
    await expect(video.locator('track[kind="captions"][srclang="tr"]')).toHaveAttribute(
      "src",
      /ksante-efsane\.vtt$/,
    );
  });

  test("the list page fetches no video before anything is played", async ({ page }) => {
    // The music streams on for minutes: with it the network never comes to rest.
    await seedSettings(page, { music: false });
    const videoRequests: string[] = [];
    page.on("request", (request) => {
      // Only post videos: the background music is media too and may start on its own.
      if (new URL(request.url()).pathname.startsWith("/videos/")) videoRequests.push(request.url());
    });
    await page.goto("/paylasimlar");
    await expect(page.getByRole("list", { name: "Yazı listesi" })).toBeVisible();
    await page.waitForLoadState("networkidle");

    expect(videoRequests).toEqual([]);
  });

  test("links up and down the list in its pinned order", async ({ page }) => {
    await page.goto(`/paylasimlar/${UNION.slug}`);

    const nav = page.getByRole("navigation", { name: "Yazılar arasında gezinme" });
    await expect(nav.getByRole("link", { name: /Önceki yazı/ })).toContainText(VIDEO_POST.title);
    await expect(nav.getByRole("link", { name: /Sonraki yazı/ })).toContainText(LAUNCH.title);

    await nav.getByRole("link", { name: /Sonraki yazı/ }).click();
    await expect(page).toHaveURL(new RegExp(`/paylasimlar/${LAUNCH.slug}$`));
  });

  test("the pinned post has no 'next' and the last one no 'previous'", async ({ page }) => {
    await page.goto(`/paylasimlar/${LAUNCH.slug}`);
    await expect(page.getByRole("link", { name: /Sonraki yazı/ })).toHaveCount(0);

    await page.goto(`/paylasimlar/${VIDEO_POST.slug}`);
    await expect(page.getByRole("link", { name: /Önceki yazı/ })).toHaveCount(0);
  });

  test("has its own title, description and Open Graph tags", async ({ page }) => {
    await page.goto(`/paylasimlar/${UNION.slug}`);

    await expect(page).toHaveTitle(/Ev Gençleri Yönetim Birliği/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /Daha güçlü ev gençleri, daha iyi bir gelecek/,
    );
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      /ev-gencleri-baskan\.jpg$/,
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      new RegExp(`/paylasimlar/${UNION.slug}$`),
    );
  });

  test("an unknown slug is a 404", async ({ request }) => {
    const response = await request.get("/paylasimlar/olmayan-yazi");

    expect(response.status()).toBe(404);
  });

  test("does not scroll horizontally", async ({ page }) => {
    for (const slug of [UNION.slug, VIDEO_POST.slug]) {
      for (const viewport of [DESKTOP, PHONE]) {
        await page.setViewportSize(viewport);
        await page.goto(`/paylasimlar/${slug}`);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await hasHorizontalScroll(page)).toBe(false);
      }
    }
  });
});
