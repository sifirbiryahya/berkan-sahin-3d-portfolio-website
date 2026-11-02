import { z } from "zod";

export const DEFAULT_SITE_URL = "http://localhost:3000";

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
  const result = envSchema.safeParse({
    NEXT_PUBLIC_SITE_URL: source.NEXT_PUBLIC_SITE_URL,
  });

  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }

  return result.data;
}

// Next.js only inlines NEXT_PUBLIC_* when they are read as `process.env.NAME`, so read it explicitly.
export const env: Env = parseEnv({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
});
