import "server-only";

import { CONTACT_LIMITS, HONEYPOT_FIELD } from "@/config/contact";
import type { ServerEnv } from "@/config/env.server";
import { getClientIp, type RateLimiter } from "@/lib/rateLimit";

import { resolveDeliveryMode, type RuntimeInfo } from "./delivery";
import { buildContactEmail } from "./email";
import type { ContactResponse } from "./response";
import { sendViaConsole, sendViaResend, type SendResult } from "./send";
import { contactSchema, toFieldErrors } from "./schema";

const HTTP = {
  ok: 200,
  badRequest: 400,
  forbidden: 403,
  payloadTooLarge: 413,
  unsupportedMediaType: 415,
  unprocessable: 422,
  tooManyRequests: 429,
  serverError: 500,
  badGateway: 502,
  unavailable: 503,
} as const;

/** The one key of the limiter that counts every e-mail sent, whoever asked. */
const GLOBAL_KEY = "all-visitors";

export interface ContactHandlerDeps {
  /** Per client address. */
  limiter: RateLimiter;
  /** Counts e-mails actually sent across all clients (see CONTACT_GLOBAL_RATE_LIMIT). */
  globalLimiter: RateLimiter;
  /** Reads and validates the server environment; may throw if it is misconfigured. */
  getEnv: () => ServerEnv;
  getRuntime: () => RuntimeInfo;
  fetchImpl?: typeof fetch;
}

function respond(body: ContactResponse, status: number, headers?: HeadersInit): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

function failure(
  code: "rate_limited" | "invalid_request" | "server",
  status: number,
  headers?: HeadersInit,
): Response {
  return respond({ ok: false, code }, status, headers);
}

/** Reads the body as text, giving up (null) as soon as it is larger than `maxBytes`. */
async function readLimitedText(request: Request, maxBytes: number): Promise<string | null> {
  if (!request.body) return "";

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function isHoneypotFilled(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false;
  const value = (body as Record<string, unknown>)[HONEYPOT_FIELD];
  return typeof value === "string" && value.trim() !== "";
}

/**
 * `POST /api/contact`. Order of checks: same origin → JSON content type → declared size →
 * rate limit → body (size-capped) → bot trap → schema → delivery. Every failure answers with a
 * short generic body; details go to the server log only, never to the visitor.
 */
export function createContactHandler({
  limiter,
  globalLimiter,
  getEnv,
  getRuntime,
  fetchImpl,
}: ContactHandlerDeps) {
  return async function POST(request: Request): Promise<Response> {
    // A browser always sends Origin on a cross-origin POST; a missing or foreign one is refused.
    if (request.headers.get("origin") !== new URL(request.url).origin) {
      return failure("invalid_request", HTTP.forbidden);
    }

    // A plain cross-site <form> cannot send JSON, so this also closes the simple CSRF route.
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return failure("invalid_request", HTTP.unsupportedMediaType);
    }

    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    if (declaredLength > CONTACT_LIMITS.bodyMaxBytes) {
      return failure("invalid_request", HTTP.payloadTooLarge);
    }

    const limit = limiter.check(getClientIp(request.headers));
    if (!limit.allowed) {
      return failure("rate_limited", HTTP.tooManyRequests, {
        "Retry-After": String(limit.retryAfterSeconds),
      });
    }

    const text = await readLimitedText(request, CONTACT_LIMITS.bodyMaxBytes);
    if (text === null) return failure("invalid_request", HTTP.payloadTooLarge);

    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return failure("invalid_request", HTTP.badRequest);
    }

    // Bots fill every field. Answer as if it worked, and send nothing.
    if (isHoneypotFilled(body)) return respond({ ok: true }, HTTP.ok);

    const parsed = contactSchema.safeParse(body);
    if (!parsed.success) {
      return respond(
        { ok: false, code: "validation", fieldErrors: toFieldErrors(parsed.error) },
        HTTP.unprocessable,
      );
    }

    let env: ServerEnv;
    try {
      env = getEnv();
    } catch (error) {
      console.error(
        `[contact] ${error instanceof Error ? error.message : "Invalid configuration"}`,
      );
      return failure("server", HTTP.unavailable);
    }

    const mode = resolveDeliveryMode(env, getRuntime());
    if (mode === "unavailable") {
      console.error("[contact] Delivery is not configured; the message was not sent.");
      return failure("server", HTTP.unavailable);
    }

    const email = buildContactEmail(parsed.data);
    let result: SendResult;
    if (mode === "console") {
      result = sendViaConsole(email);
    } else {
      // `resolveDeliveryMode` returns "resend" only when both values exist.
      const apiKey = env.RESEND_API_KEY;
      const to = env.CONTACT_TO_EMAIL;
      if (!apiKey || !to) {
        console.error("[contact] Resend mode without key or recipient (unreachable by design).");
        return failure("server", HTTP.serverError);
      }

      const overall = globalLimiter.check(GLOBAL_KEY);
      if (!overall.allowed) {
        console.error("[contact] Global send limit reached; message not sent.");
        return failure("rate_limited", HTTP.tooManyRequests, {
          "Retry-After": String(overall.retryAfterSeconds),
        });
      }
      result = await sendViaResend(email, { apiKey, to, from: env.CONTACT_FROM_EMAIL }, fetchImpl);
    }

    return result.ok ? respond({ ok: true }, HTTP.ok) : failure("server", HTTP.badGateway);
  };
}
