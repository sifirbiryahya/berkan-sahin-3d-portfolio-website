/** Constants of the contact form and its API. Texts the visitor reads are Turkish by design. */

export const CONTACT_API_PATH = "/api/contact";

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

/** Subject choices, in the order of the select. `id` is what the API accepts. */
export const CONTACT_SUBJECTS = [
  { id: "genel", label: "Genel" },
  { id: "is-birligi", label: "İş Birliği" },
  { id: "proje-teklifi", label: "Proje Teklifi" },
  { id: "diger", label: "Diğer" },
] as const;

export type ContactSubjectId = (typeof CONTACT_SUBJECTS)[number]["id"];

/** Tuple form of the ids for `z.enum`. */
export const CONTACT_SUBJECT_IDS = ["genel", "is-birligi", "proje-teklifi", "diger"] as const;

/** Visible lines of the message box (it grows with `resize`, the limit is CONTACT_LIMITS). */
export const CONTACT_MESSAGE_ROWS = 4;

export const CONTACT_LIMITS = {
  nameMin: 2,
  nameMax: 80,
  emailMax: 254,
  messageMin: 10,
  messageMax: 2000,
  /** Largest request body the API reads. A valid message is about 8 KB at most (UTF-8). */
  bodyMaxBytes: 8 * 1024,
  /** Longest e-mail subject line built from the subject label and the visitor's name. */
  emailSubjectMax: 150,
  /** Longest provider error name written to the server log. */
  logValueMax: 80,
} as const;

/**
 * Per-IP limit on `POST /api/contact`. The limiter is in memory, so on serverless hosting it is
 * best effort per instance (see docs/adr/0007-posts-and-contact-backend.md for the upgrade path).
 */
export const CONTACT_RATE_LIMIT = {
  max: 5,
  windowMs: 10 * SECONDS_PER_MINUTE * MS_PER_SECOND,
  /** Upper bound on tracked IPs, so memory cannot grow without limit. */
  maxKeys: 5000,
} as const;

/**
 * Backstop on e-mails actually sent, counted across all visitors. The per-IP limit above can be
 * dodged where the proxy does not overwrite x-forwarded-for; this one cannot. It is counted per
 * server instance (docs/adr/0007, addendum), so it is a fifth of Resend's 100 e-mails a day: a few
 * instances together still leave some of the quota. The firewall rule in docs/DEPLOY.md is the
 * limit that holds across all of them.
 */
export const CONTACT_GLOBAL_RATE_LIMIT = {
  max: 20,
  windowMs: HOURS_PER_DAY * MINUTES_PER_HOUR * SECONDS_PER_MINUTE * MS_PER_SECOND,
  maxKeys: 1,
} as const;

export const CONTACT_TIMEOUTS = {
  /** The browser gives up on the API after this long. */
  submitMs: 15 * MS_PER_SECOND,
  /** The server gives up on Resend after this long. */
  resendMs: 10 * MS_PER_SECOND,
} as const;

/** Name of the hidden bot-trap input. Real visitors never see or fill it. */
export const HONEYPOT_FIELD = "ref_code";

export const RESEND_API_URL = "https://api.resend.com/emails";

/** Used when CONTACT_FROM_EMAIL is not set. Resend delivers this sender only to the account owner. */
export const DEFAULT_FROM_EMAIL = "Berkan Şahin Web <onboarding@resend.dev>";

export const CONTACT_EMAIL_SUBJECT_PREFIX = "[İletişim]";

/** Validation messages shared by the form (client) and the API (server). */
export const CONTACT_ERRORS = {
  nameRequired: "Ad soyad gerekli.",
  nameShort: `Ad soyad en az ${CONTACT_LIMITS.nameMin} karakter olmalı.`,
  nameLong: `Ad soyad en fazla ${CONTACT_LIMITS.nameMax} karakter olabilir.`,
  nameChars: "Ad soyad satır sonu veya denetim karakteri içeremez.",
  emailRequired: "E-posta adresi gerekli.",
  emailInvalid: "Geçerli bir e-posta adresi girin.",
  emailLong: `E-posta adresi en fazla ${CONTACT_LIMITS.emailMax} karakter olabilir.`,
  emailChars: "E-posta adresi satır sonu veya boşluk içeremez.",
  subjectRequired: "Lütfen bir konu seçin.",
  messageRequired: "Mesaj gerekli.",
  messageShort: `Mesaj en az ${CONTACT_LIMITS.messageMin} karakter olmalı.`,
  messageLong: `Mesaj en fazla ${CONTACT_LIMITS.messageMax} karakter olabilir.`,
  messageChars: "Mesaj geçersiz denetim karakterleri içeriyor.",
} as const;
