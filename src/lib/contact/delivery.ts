import type { ServerEnv } from "@/config/env.server";

export type DeliveryMode = "resend" | "console" | "unavailable";

export interface RuntimeInfo {
  /** `process.env.NODE_ENV` */
  nodeEnv: string | undefined;
  /** `process.env.VERCEL_ENV` (production | preview | development on Vercel, unset elsewhere). */
  vercelEnv: string | undefined;
}

/**
 * Decides how a message leaves the server.
 *
 * - `console` (logs instead of mailing) is an explicit DEV mode: it must be requested with
 *   CONTACT_DELIVERY_MODE=console, or it is used automatically only by `next dev` when no key is
 *   configured. It is refused on Vercel production and preview deployments, so messages can never
 *   vanish there or end up in their logs. (On another host it works when requested explicitly:
 *   keep CONTACT_DELIVERY_MODE empty in any real deployment.)
 * - With no usable configuration in production the answer is `unavailable` (fail closed).
 */
export function resolveDeliveryMode(
  env: Pick<ServerEnv, "RESEND_API_KEY" | "CONTACT_TO_EMAIL" | "CONTACT_DELIVERY_MODE">,
  { nodeEnv, vercelEnv }: RuntimeInfo,
): DeliveryMode {
  const canSend = Boolean(env.RESEND_API_KEY && env.CONTACT_TO_EMAIL);
  // Vercel logs of a deployment (preview URLs are often public) must never receive visitors' messages.
  const onVercelDeployment = vercelEnv === "production" || vercelEnv === "preview";

  switch (env.CONTACT_DELIVERY_MODE) {
    case "console":
      return onVercelDeployment ? "unavailable" : "console";
    case "resend":
      return canSend ? "resend" : "unavailable";
    default:
      if (canSend) return "resend";
      return nodeEnv === "development" ? "console" : "unavailable";
  }
}
