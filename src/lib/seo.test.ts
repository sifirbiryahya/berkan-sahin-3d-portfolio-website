import { describe, expect, it } from "vitest";

import { absoluteUrl, buildRobots, buildSitemap, isIndexable } from "./seo";

const SITE = "https://berkan.vercel.app";

describe("isIndexable", () => {
  it("allows the live deployment and builds outside Vercel", () => {
    expect(isIndexable("production")).toBe(true);
    expect(isIndexable(undefined)).toBe(true);
  });

  it("keeps preview and development deployments out of search results", () => {
    expect(isIndexable("preview")).toBe(false);
    expect(isIndexable("development")).toBe(false);
    expect(isIndexable("")).toBe(false);
  });
});

describe("absoluteUrl", () => {
  it("joins the address and the path with exactly one slash", () => {
    expect(absoluteUrl(SITE, "/cv")).toBe(`${SITE}/cv`);
    expect(absoluteUrl(`${SITE}/`, "/cv")).toBe(`${SITE}/cv`);
    expect(absoluteUrl(SITE, "/")).toBe(`${SITE}/`);
  });
});

describe("buildRobots", () => {
  it("disallows everything and names no sitemap when the deployment is not indexable", () => {
    expect(buildRobots(SITE, false)).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  it("allows the live site, hides the API and points to the sitemap", () => {
    expect(buildRobots(SITE, true)).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: ["/api/"] },
      sitemap: `${SITE}/sitemap.xml`,
    });
  });
});

describe("buildSitemap", () => {
  const posts = [
    { slug: "ilk-yazi", date: "2026-11-01" },
    { slug: "ikinci-yazi", date: "2026-11-10" },
  ];
  const entries = buildSitemap(SITE, posts);

  it("lists the home page, the four interior pages, the privacy page and the credits", () => {
    expect(entries.slice(0, 7).map((entry) => entry.url)).toEqual([
      `${SITE}/`,
      `${SITE}/hakkimda`,
      `${SITE}/cv`,
      `${SITE}/paylasimlar`,
      `${SITE}/iletisim`,
      `${SITE}/gizlilik`,
      `${SITE}/kaynaklar`,
    ]);
  });

  it("lists every post with its date as the last modification", () => {
    expect(entries.slice(7)).toEqual([
      { url: `${SITE}/paylasimlar/ilk-yazi`, lastModified: "2026-11-01" },
      { url: `${SITE}/paylasimlar/ikinci-yazi`, lastModified: "2026-11-10" },
    ]);
  });

  it("never lists the developer-only design system", () => {
    expect(entries.some((entry) => entry.url.includes("design-system"))).toBe(false);
  });
});
