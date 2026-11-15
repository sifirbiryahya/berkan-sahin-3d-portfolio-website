import "server-only";

import { z } from "@/lib/zod";

import { DEFAULT_FROM_EMAIL } from "./contact";

/** An empty value (`KEY=` in .env) counts as "not set". */
function optional<Schema extends z.ZodType>(schema: Schema) {
  return z.preprocess((value) => (value === "" ? undefined : value), schema.optional());
}

/** Header-safe: a display name and an address on one line. */
const NO_CONTROL_CHARS = /^[^\u0000-\u001f\u007f]*$/;

const serverEnvSchema = z.object({
  RESEND_API_KEY: optional(z.string().trim().startsWith("re_")),
  /** Where the contact messages are delivered. */
  CONTACT_TO_EMAIL: optional(z.email()),
  /** Sender shown in the mail: `address` or `Name <address>`. */
  CONTACT_FROM_EMAIL: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().trim().min(3).regex(NO_CONTROL_CHARS).default(DEFAULT_FROM_EMAIL),
  ),
  /** `console` logs the message instead of sending it (development only, see delivery.ts). */
  CONTACT_DELIVERY_MODE: optional(z.enum(["resend", "console"])),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Validates the server-only environment. Secrets live here and nowhere else: this module imports
 * `server-only`, so a client component importing it fails the build. It is read per request, not
 * at import, so `next build` works without any key. Errors name the variables, never the values.
 */
export function parseServerEnv(source: Readonly<Record<string, string | undefined>>): ServerEnv {
  const result = serverEnvSchema.safeParse({
    RESEND_API_KEY: source.RESEND_API_KEY,
    CONTACT_TO_EMAIL: source.CONTACT_TO_EMAIL,
    CONTACT_FROM_EMAIL: source.CONTACT_FROM_EMAIL,
    CONTACT_DELIVERY_MODE: source.CONTACT_DELIVERY_MODE,
  });

  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Invalid server environment variables: ${names.join(", ")}`);
  }

  return result.data;
}
