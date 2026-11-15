import type { MetadataRoute } from "next";

import { postHref } from "@/config/routes";
import {
  ROBOTS_DISALLOWED_PATHS,
  SITEMAP_PAGE_PATHS,
  SITEMAP_PATH,
  VERCEL_PRODUCTION,
} from "@/config/seo";

const ALL_CRAWLERS = "*";
const EVERYTHING = "/";

/**
 * Whether this deployment may appear in search results. Only the live Vercel deployment may;
 * preview deployments are often public URLs and must not reach Google. Where `VERCEL_ENV` is not
 * set at all (a local build, CI) the build is not public anyway, so it counts as indexable and a
 * local `robots.txt` stays harmless to read.
 */
export function isIndexable(vercelEnv: string | undefined): boolean {
  return vercelEnv === undefined || vercelEnv === VERCEL_PRODUCTION;
}

/** The site address without a trailing slash, so paths ("/cv") can be appended. */
function trimSiteUrl(siteUrl: string): string {
  return siteUrl.replace(/\/+$/, "");
}

/** Absolute address of a path of the site ("/" gives "https://example.com/"). */
export function absoluteUrl(siteUrl: string, pathname: string): string {
  return `${trimSiteUrl(siteUrl)}${pathname}`;
}

export function buildRobots(siteUrl: string, indexable: boolean): MetadataRoute.Robots {
  if (!indexable) {
    return { rules: { userAgent: ALL_CRAWLERS, disallow: EVERYTHING } };
  }
  return {
    rules: {
      userAgent: ALL_CRAWLERS,
      allow: EVERYTHING,
      disallow: [...ROBOTS_DISALLOWED_PATHS],
    },
    sitemap: absoluteUrl(siteUrl, SITEMAP_PATH),
  };
}

export interface SitemapPost {
  slug: string;
  /** Publication date, `YYYY-MM-DD`. */
  date: string;
}

/** Every public page: the fixed ones, then each post (its date is when it was last changed). */
export function buildSitemap(
  siteUrl: string,
  posts: readonly SitemapPost[],
): MetadataRoute.Sitemap {
  return [
    ...SITEMAP_PAGE_PATHS.map((pathname) => ({ url: absoluteUrl(siteUrl, pathname) })),
    ...posts.map((post) => ({
      url: absoluteUrl(siteUrl, postHref(post.slug)),
      lastModified: post.date,
    })),
  ];
}
