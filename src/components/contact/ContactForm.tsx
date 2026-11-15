"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/Button";
import { CircleAlert } from "@/components/ui/icons";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { CONTACT_MESSAGE_ROWS, CONTACT_SUBJECTS } from "@/config/contact";
import { ROUTES } from "@/config/routes";
import { contactPage } from "@/content/contact";
import { CONTACT_FIELDS } from "@/lib/contact/schema";

import { ContactSuccess } from "./ContactSuccess";
import { HoneypotField } from "./HoneypotField";
import { useContactForm } from "./useContactForm";

const { fields } = contactPage;

/** Stable ids so the error summary can link to each control. */
const FIELD_IDS = {
  name: "contact-name",
  email: "contact-email",
  subject: "contact-subject",
  message: "contact-message",
} as const;

/**
 * The contact form on parchment. Fields are checked live (when left, then on change), a send is
 * one request at a time, and the result is announced: errors per field (aria-describedby +
 * role="alert"), a summary with links at the top, progress in a live region, success by moving
 * focus to the message and back to the first field after "Yeni mesaj yaz".
 */
export function ContactForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const form = useContactForm(formRef);
  const wasSuccess = useRef(false);

  // After "Yeni mesaj yaz" the success panel (and the focused button in it) disappears: put focus
  // on the first field instead of letting it fall back to the top of the page.
  useEffect(() => {
    if (form.status === "success") {
      wasSuccess.current = true;
    } else if (form.status === "idle" && wasSuccess.current) {
      wasSuccess.current = false;
      formRef.current?.querySelector<HTMLElement>(`#${FIELD_IDS.name}`)?.focus();
    }
  }, [form.status]);

  if (form.status === "success") {
    return <ContactSuccess onReset={form.reset} />;
  }

  const loading = form.status === "loading";
  const invalidFields = CONTACT_FIELDS.filter((field) => form.errors[field]);

  return (
    <form ref={formRef} noValidate onSubmit={form.submit} className="relative flex flex-col gap-4">
      {form.formError ? (
        <div role="alert" className="flex items-start gap-2 text-sm font-medium text-ink-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <div>
            <p>{form.formError}</p>
            {invalidFields.length > 0 ? (
              <ul className="mt-1 list-disc pl-5">
                {invalidFields.map((field) => (
                  <li key={field}>
                    <a href={`#${FIELD_IDS[field]}`} className="underline underline-offset-2">
                      {fields[field].label}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}

      <Input
        tone="parchment"
        id={FIELD_IDS.name}
        name="name"
        label={fields.name.label}
        placeholder={fields.name.placeholder}
        autoComplete="name"
        required
        value={form.values.name}
        error={form.errors.name}
        onChange={(event) => form.setValue("name", event.target.value)}
        onBlur={() => form.blurField("name")}
      />
      <Input
        tone="parchment"
        id={FIELD_IDS.email}
        name="email"
        type="email"
        inputMode="email"
        label={fields.email.label}
        placeholder={fields.email.placeholder}
        autoComplete="email"
        required
        value={form.values.email}
        error={form.errors.email}
        onChange={(event) => form.setValue("email", event.target.value)}
        onBlur={() => form.blurField("email")}
      />
      <Select
        tone="parchment"
        id={FIELD_IDS.subject}
        name="subject"
        label={fields.subject.label}
        required
        value={form.values.subject}
        error={form.errors.subject}
        onChange={(event) => form.setValue("subject", event.target.value)}
        onBlur={() => form.blurField("subject")}
      >
        <option value="" disabled>
          {fields.subject.placeholder}
        </option>
        {CONTACT_SUBJECTS.map((subject) => (
          <option key={subject.id} value={subject.id}>
            {subject.label}
          </option>
        ))}
      </Select>
      <Textarea
        tone="parchment"
        id={FIELD_IDS.message}
        name="message"
        rows={CONTACT_MESSAGE_ROWS}
        label={fields.message.label}
        placeholder={fields.message.placeholder}
        required
        value={form.values.message}
        error={form.errors.message}
        onChange={(event) => form.setValue("message", event.target.value)}
        onBlur={() => form.blurField("message")}
      />

      <HoneypotField
        label={contactPage.honeypotLabel}
        value={form.honeypot}
        onChange={form.setHoneypot}
      />

      <Button type="submit" variant="ink" size="lg" loading={loading} className="w-full">
        {contactPage.submit}
      </Button>

      {/* Always in the DOM so screen readers pick up the change from empty to "sending"; it only
          takes up space while it has something to say. */}
      <p
        role="status"
        aria-live="polite"
        className={loading ? "text-center text-sm text-ink-muted" : "sr-only"}
      >
        {loading ? contactPage.submitting : ""}
      </p>

      <p className="text-center text-sm text-ink-muted">
        {contactPage.privacyNote}{" "}
        {/* A real link, not prefetched: the page is a plain one and the form may sit in a room's dialog. */}
        <Link
          href={ROUTES.privacy}
          prefetch={false}
          className="font-medium text-ink underline underline-offset-2"
        >
          {contactPage.privacyLinkLabel}
        </Link>
      </p>
    </form>
  );
}
