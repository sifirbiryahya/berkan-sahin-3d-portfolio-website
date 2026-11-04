import "server-only";

import { CONTACT_LIMITS, CONTACT_TIMEOUTS, RESEND_API_URL } from "@/config/contact";

import type { ContactEmail } from "./email";

export type SendResult = { ok: true } | { ok: false };

export interface ResendSettings {
  apiKey: string;
  to: string;
  from: string;
}

/**
 * Sends one mail through Resend's REST API (a single endpoint, so no SDK dependency).
 * Failures are logged without the message, the visitor's address or the key: only the HTTP status
 * and Resend's error name. The caller shows the visitor a generic error.
 */
export async function sendViaResend(
  email: ContactEmail,
  settings: ResendSettings,
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult> {
  try {
    const response = await fetchImpl(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: settings.from,
        to: [settings.to],
        subject: email.subject,
        text: email.text,
        html: email.html,
        reply_to: email.replyTo,
      }),
      signal: AbortSignal.timeout(CONTACT_TIMEOUTS.resendMs),
      cache: "no-store",
    });

    if (response.ok) return { ok: true };

    let errorName = "unknown";
    try {
      const body: unknown = await response.json();
      if (typeof body === "object" && body !== null && "name" in body) {
        errorName = String(body.name).slice(0, CONTACT_LIMITS.logValueMax);
      }
    } catch {
      // The body is only used for the log line.
    }
    console.error(`[contact] Resend rejected the request: status ${response.status}, ${errorName}`);
    return { ok: false };
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    console.error(`[contact] Resend request failed: ${name}`);
    return { ok: false };
  }
}

/** DEV mode: prints the mail to the server console instead of sending it. */
export function sendViaConsole(email: ContactEmail): SendResult {
  console.warn(
    `[contact:dev] DEV delivery mode, no e-mail is sent.\nSubject: ${email.subject}\nReply-To: ${email.replyTo}\n\n${email.text}`,
  );
  return { ok: true };
}
