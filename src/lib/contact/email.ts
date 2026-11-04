import {
  CONTACT_EMAIL_SUBJECT_PREFIX,
  CONTACT_LIMITS,
  CONTACT_SUBJECTS,
  type ContactSubjectId,
} from "@/config/contact";

import type { ContactInput } from "./schema";

export interface ContactEmail {
  subject: string;
  text: string;
  html: string;
  /** The visitor's (validated) address, so replying answers them. */
  replyTo: string;
}

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

/** Makes a value safe for a header line: control characters (CR, LF, ...) become spaces. */
export function toHeaderValue(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function subjectLabel(id: ContactSubjectId): string {
  return CONTACT_SUBJECTS.find((subject) => subject.id === id)?.label ?? id;
}

/**
 * Builds the mail the site owner receives. The data has already passed `contactSchema`; this
 * still sanitizes the subject line and escapes everything placed in the HTML part.
 */
export function buildContactEmail(data: ContactInput): ContactEmail {
  const label = subjectLabel(data.subject);
  const subject = toHeaderValue(`${CONTACT_EMAIL_SUBJECT_PREFIX} ${label} — ${data.name}`).slice(
    0,
    CONTACT_LIMITS.emailSubjectMax,
  );

  const text = [
    `Ad Soyad: ${data.name}`,
    `E-posta: ${data.email}`,
    `Konu: ${label}`,
    "",
    "Mesaj:",
    data.message,
  ].join("\n");

  const html = [
    `<p><strong>Ad Soyad:</strong> ${escapeHtml(data.name)}</p>`,
    `<p><strong>E-posta:</strong> ${escapeHtml(data.email)}</p>`,
    `<p><strong>Konu:</strong> ${escapeHtml(label)}</p>`,
    `<p><strong>Mesaj:</strong></p>`,
    `<p>${escapeHtml(data.message).replace(/\r?\n/g, "<br>")}</p>`,
  ].join("\n");

  return { subject, text, html, replyTo: data.email };
}
