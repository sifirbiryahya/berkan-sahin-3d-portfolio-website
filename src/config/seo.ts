import { ROUTES } from "./routes";

/**
 * What search engines are told about the site (`app/robots.ts`, `app/sitemap.ts`, `lib/seo.ts`).
 */

/** The pages that always exist, in the order the sitemap lists them (posts follow). */
export const SITEMAP_PAGE_PATHS = [
  ROUTES.square,
  ROUTES.about,
  ROUTES.cv,
  ROUTES.posts,
  ROUTES.contact,
  ROUTES.privacy,
  ROUTES.credits,
] as const;

/** Name of the Vercel environment variable that tells production from preview deployments. */
export const VERCEL_ENV_NAME = "VERCEL_ENV";
/** Its value on the live (production) deployment. */
export const VERCEL_PRODUCTION = "production";

/** Where the sitemap is served (Next's `app/sitemap.ts` convention). */
export const SITEMAP_PATH = "/sitemap.xml";

/** Paths crawlers are asked to leave alone even on the live site (the contact form's endpoint). */
export const ROBOTS_DISALLOWED_PATHS = ["/api/"] as const;
