import { z } from "@/lib/zod";

import {
  CONTACT_ERRORS,
  CONTACT_LIMITS,
  CONTACT_SUBJECT_IDS,
  type ContactSubjectId,
} from "@/config/contact";

/**
 * The contact form's schema, used by the browser (live validation) and by the API (the real check).
 * Keep it free of server-only imports.
 */

/** No ASCII control characters at all: CR/LF would allow e-mail header injection. */
const NO_CONTROL_CHARS = /^[^\u0000-\u001f\u007f]*$/;
/** A message may contain line breaks and tabs, but no other control characters. */
const MESSAGE_CHARS = /^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]*$/;

export const contactSchema = z.object({
  name: z
    .string({ error: CONTACT_ERRORS.nameRequired })
    .trim()
    .min(1, CONTACT_ERRORS.nameRequired)
    .min(CONTACT_LIMITS.nameMin, CONTACT_ERRORS.nameShort)
    .max(CONTACT_LIMITS.nameMax, CONTACT_ERRORS.nameLong)
    .regex(NO_CONTROL_CHARS, CONTACT_ERRORS.nameChars),
  email: z
    .string({ error: CONTACT_ERRORS.emailRequired })
    .trim()
    .min(1, CONTACT_ERRORS.emailRequired)
    .max(CONTACT_LIMITS.emailMax, CONTACT_ERRORS.emailLong)
    .regex(NO_CONTROL_CHARS, CONTACT_ERRORS.emailChars)
    .pipe(z.email(CONTACT_ERRORS.emailInvalid)),
  subject: z.enum(CONTACT_SUBJECT_IDS, { error: CONTACT_ERRORS.subjectRequired }),
  message: z
    .string({ error: CONTACT_ERRORS.messageRequired })
    .trim()
    .min(1, CONTACT_ERRORS.messageRequired)
    .min(CONTACT_LIMITS.messageMin, CONTACT_ERRORS.messageShort)
    .max(CONTACT_LIMITS.messageMax, CONTACT_ERRORS.messageLong)
    .regex(MESSAGE_CHARS, CONTACT_ERRORS.messageChars),
});

export type ContactInput = z.infer<typeof contactSchema>;
export type ContactField = keyof ContactInput;
export type ContactFieldErrors = Partial<Record<ContactField, string>>;

export const CONTACT_FIELDS = [
  "name",
  "email",
  "subject",
  "message",
] as const satisfies readonly ContactField[];

export type { ContactSubjectId };

/** The first message of each failing field. Never contains the visitor's input. */
export function toFieldErrors(error: z.ZodError<ContactInput>): ContactFieldErrors {
  const { fieldErrors } = z.flattenError(error);
  const result: ContactFieldErrors = {};
  for (const field of CONTACT_FIELDS) {
    const message = fieldErrors[field]?.[0];
    if (message) result[field] = message;
  }
  return result;
}

/** Validates the value of one field, for live feedback while the visitor types. */
export function validateField(
  field: ContactField,
  values: Readonly<Record<ContactField, string>>,
): string | undefined {
  const result = contactSchema.shape[field].safeParse(values[field]);
  return result.success ? undefined : result.error.issues[0]?.message;
}
