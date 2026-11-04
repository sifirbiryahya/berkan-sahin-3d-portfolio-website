import { CONTACT_GLOBAL_RATE_LIMIT, CONTACT_RATE_LIMIT } from "@/config/contact";
import { parseServerEnv } from "@/config/env.server";
import { createContactHandler } from "@/lib/contact/handler";
import { createRateLimiter } from "@/lib/rateLimit";

export const runtime = "nodejs";

/** Only POST is exported; Next answers every other method with 405 and an Allow header. */
export const POST = createContactHandler({
  limiter: createRateLimiter(CONTACT_RATE_LIMIT),
  globalLimiter: createRateLimiter(CONTACT_GLOBAL_RATE_LIMIT),
  getEnv: () => parseServerEnv(process.env),
  getRuntime: () => ({ nodeEnv: process.env.NODE_ENV, vercelEnv: process.env.VERCEL_ENV }),
});
