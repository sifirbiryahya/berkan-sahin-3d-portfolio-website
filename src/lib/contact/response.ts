import { z } from "@/lib/zod";

import { CONTACT_FIELDS } from "./schema";

/**
 * What `POST /api/contact` answers. Shared so the browser validates the reply too instead of
 * trusting it. Error replies never carry internal detail.
 */
export const contactResponseSchema = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({
    ok: z.literal(false),
    code: z.literal("validation"),
    fieldErrors: z.partialRecord(z.enum(CONTACT_FIELDS), z.string()),
  }),
  z.object({
    ok: z.literal(false),
    code: z.enum(["rate_limited", "invalid_request", "server"]),
  }),
]);

export type ContactResponse = z.infer<typeof contactResponseSchema>;
