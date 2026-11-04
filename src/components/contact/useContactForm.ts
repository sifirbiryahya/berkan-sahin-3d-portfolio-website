"use client";

import { useCallback, useRef, useState, type FormEvent, type RefObject } from "react";

import { CONTACT_API_PATH, CONTACT_TIMEOUTS, HONEYPOT_FIELD } from "@/config/contact";
import { contactPage } from "@/content/contact";
import { contactResponseSchema } from "@/lib/contact/response";
import {
  CONTACT_FIELDS,
  contactSchema,
  toFieldErrors,
  validateField,
  type ContactField,
  type ContactFieldErrors,
} from "@/lib/contact/schema";

export type SubmitStatus = "idle" | "loading" | "success" | "error";

export type ContactValues = Record<ContactField, string>;

const EMPTY_VALUES: ContactValues = { name: "", email: "", subject: "", message: "" };

export interface ContactFormState {
  values: ContactValues;
  /** Value of the hidden bot-trap input. */
  honeypot: string;
  errors: ContactFieldErrors;
  status: SubmitStatus;
  /** Form-level error (network, server, rate limit); field errors are in `errors`. */
  formError: string | null;
  setValue: (field: ContactField, value: string) => void;
  setHoneypot: (value: string) => void;
  /** Validates one field when the visitor leaves it. */
  blurField: (field: ContactField) => void;
  submit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  reset: () => void;
}

/**
 * State and behaviour of the contact form: live validation (a field is checked when it is left,
 * then on every change), one request at a time, and the four submit states. The server repeats the
 * validation with the same schema; its reply is validated here too before it is trusted.
 */
export function useContactForm(formRef: RefObject<HTMLFormElement | null>): ContactFormState {
  // A ref, not state: two quick submits in the same tick must not both pass.
  const inFlight = useRef(false);

  const [values, setValues] = useState<ContactValues>(EMPTY_VALUES);
  const [honeypot, setHoneypot] = useState("");
  const [errors, setErrors] = useState<ContactFieldErrors>({});
  const [touched, setTouched] = useState<Partial<Record<ContactField, boolean>>>({});
  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [formError, setFormError] = useState<string | null>(null);

  const setFieldError = useCallback((field: ContactField, message: string | undefined) => {
    setErrors((current) => {
      const next = { ...current };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  }, []);

  const setValue = useCallback(
    (field: ContactField, value: string) => {
      setValues((current) => ({ ...current, [field]: value }));
      // Once a field has been left (or failed on the server), keep its message up to date.
      if (touched[field] || errors[field]) {
        setFieldError(field, validateField(field, { ...values, [field]: value }));
      }
    },
    [touched, errors, values, setFieldError],
  );

  const blurField = useCallback(
    (field: ContactField) => {
      setTouched((current) => ({ ...current, [field]: true }));
      setFieldError(field, validateField(field, values));
    },
    [values, setFieldError],
  );

  const focusField = useCallback(
    (errorsToShow: ContactFieldErrors) => {
      const first = CONTACT_FIELDS.find((field) => errorsToShow[field]);
      const element = first ? formRef.current?.elements.namedItem(first) : null;
      if (element instanceof HTMLElement) element.focus();
    },
    [formRef],
  );

  const submit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (inFlight.current) return;

      const parsed = contactSchema.safeParse(values);
      if (!parsed.success) {
        const fieldErrors = toFieldErrors(parsed.error);
        setErrors(fieldErrors);
        setTouched({ name: true, email: true, subject: true, message: true });
        setFormError(contactPage.invalidSummary);
        setStatus("error");
        focusField(fieldErrors);
        return;
      }

      inFlight.current = true;
      setStatus("loading");
      setFormError(null);
      setErrors({});

      try {
        const response = await fetch(CONTACT_API_PATH, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...parsed.data, [HONEYPOT_FIELD]: honeypot }),
          signal: AbortSignal.timeout(CONTACT_TIMEOUTS.submitMs),
        });
        const reply = contactResponseSchema.safeParse(await response.json().catch(() => null));

        if (reply.success && reply.data.ok) {
          setStatus("success");
        } else if (reply.success && !reply.data.ok && reply.data.code === "validation") {
          setErrors(reply.data.fieldErrors);
          setTouched({ name: true, email: true, subject: true, message: true });
          setFormError(contactPage.invalidSummary);
          setStatus("error");
          focusField(reply.data.fieldErrors);
        } else {
          const limited = reply.success && !reply.data.ok && reply.data.code === "rate_limited";
          setFormError(limited ? contactPage.errors.rateLimited : contactPage.errors.generic);
          setStatus("error");
        }
      } catch {
        // Network failure, timeout or abort: one generic message, the details do not help a visitor.
        setFormError(contactPage.errors.generic);
        setStatus("error");
      } finally {
        inFlight.current = false;
      }
    },
    [values, honeypot, focusField],
  );

  const reset = useCallback(() => {
    setValues(EMPTY_VALUES);
    setHoneypot("");
    setErrors({});
    setTouched({});
    setFormError(null);
    setStatus("idle");
  }, []);

  // "Fix the marked fields" only makes sense while some field is still marked.
  const staleSummary = formError === contactPage.invalidSummary && Object.keys(errors).length === 0;

  return {
    values,
    honeypot,
    errors,
    status,
    formError: staleSummary ? null : formError,
    setValue,
    setHoneypot,
    blurField,
    submit,
    reset,
  };
}
