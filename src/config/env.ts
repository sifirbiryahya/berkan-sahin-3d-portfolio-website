import { z } from "@/lib/zod";

export const DEFAULT_SITE_URL = "http://localhost:3000";

/** `VERCEL_ENV` of the live deployment, and the protocol its address must use. */
const VERCEL_PRODUCTION_ENV = "production";
const PRODUCTION_PROTOCOL = "https://";

const envSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url({ protocol: /^https?$/ }).default(DEFAULT_SITE_URL),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Validates raw environment values. Throws with a readable message so a bad deploy fails at
 * startup instead of producing broken absolute URLs later.
 *
 * Only public (client-safe) values live here. Server-only secrets get their own module with
 * `server-only` in stage 3 so they can never reach the client bundle.
 */
export function parseEnv(source: Readonly<Record<string, string | undefined>>): Env {
  const siteUrl = resolveSiteUrl(source);
  const result = envSchema.safeParse({ NEXT_PUBLIC_SITE_URL: siteUrl });

  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }

  // The live site must name its own https address: the localhost default would end up in the
  // sitemap, canonical and Open Graph links. VERCEL_ENV is only known on the server and at build
  // time (it is not inlined into the client), which is exactly where those links are written.
  if (source.VERCEL_ENV === VERCEL_PRODUCTION_ENV && !siteUrl?.startsWith(PRODUCTION_PROTOCOL)) {
    throw new Error(
      `Invalid environment variables:\nNEXT_PUBLIC_SITE_URL must be set to the site's ${PRODUCTION_PROTOCOL} address in production.`,
    );
  }

  return result.data;
}

/**
 * The site address: `NEXT_PUBLIC_SITE_URL` when it is set; otherwise, on Vercel, the project's
 * production domain, which Vercel itself provides to every build (`VERCEL_PROJECT_PRODUCTION_URL`,
 * a bare host such as "name.vercel.app"), so a deploy works without setting the address by hand.
 */
function resolveSiteUrl(source: Readonly<Record<string, string | undefined>>): string | undefined {
  if (source.NEXT_PUBLIC_SITE_URL !== undefined) return source.NEXT_PUBLIC_SITE_URL;
  const vercelHost = source.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return vercelHost ? `${PRODUCTION_PROTOCOL}${vercelHost}` : undefined;
}

// Next.js only inlines NEXT_PUBLIC_* when they are read as `process.env.NAME`, so read it explicitly.
// The address is only used on the server (metadata, robots, sitemap), where the Vercel values exist.
export const env: Env = parseEnv({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  VERCEL_ENV: process.env.VERCEL_ENV,
  VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
});
