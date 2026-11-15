import type { MetadataRoute } from "next";

import { env } from "@/config/env";
import { VERCEL_ENV_NAME } from "@/config/seo";
import { buildRobots, isIndexable } from "@/lib/seo";

/** Static: read at build time, and every Vercel deployment is built with its own `VERCEL_ENV`. */
export default function robots(): MetadataRoute.Robots {
  return buildRobots(env.NEXT_PUBLIC_SITE_URL, isIndexable(process.env[VERCEL_ENV_NAME]));
}
