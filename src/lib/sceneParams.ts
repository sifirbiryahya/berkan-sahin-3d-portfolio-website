import { z } from "@/lib/zod";

import { FX_QUERY, QUALITY_QUERY_PARAM, QUALITY_TIERS, type QualityTier } from "@/config/quality";

/**
 * Switches the visitor (or a test, a measurement) can put in the URL. Both are read once, when the
 * scene is first entered; anything that does not validate is ignored.
 */
const qualitySchema = z.enum(QUALITY_TIERS);
const fxOffSchema = z.literal(FX_QUERY.off);

/** `?quality=low|medium|high` -> the tier, or null when absent or invalid. */
export function parseQualityOverride(search: string): QualityTier | null {
  const parsed = qualitySchema.safeParse(new URLSearchParams(search).get(QUALITY_QUERY_PARAM));
  return parsed.success ? parsed.data : null;
}

/** `?fx=off` -> true; absent or any other value -> false. */
export function parseFxOff(search: string): boolean {
  return fxOffSchema.safeParse(new URLSearchParams(search).get(FX_QUERY.param)).success;
}
