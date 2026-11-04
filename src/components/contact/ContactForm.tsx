"use client";

import { useRef } from "react";

import { Button } from "@/components/ui/Button";
import { CircleAlert } from "@/components/ui/icons";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { CONTACT_SUBJECTS } from "@/config/contact";
import { contactPage } from "@/content/contact";

import { ContactSuccess } from "./ContactSuccess";
import { HoneypotField } from "./HoneypotField";
import { useContactForm } from "./useContactForm";

const { fields } = contactPage;

/**
 * The contact form on parchment. Fields are checked live (when left, then on change), a send is
 * one request at a time, and the result is announced: errors per field (aria-describedby +
 * role="alert"), progress and form-level errors in live regions, success by moving focus.
 */
export function ContactForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const form = useContactForm(formRef);

  if (form.status === "success") {
    return <ContactSuccess onReset={form.reset} />;
  }

  const loading = form.status === "loading";

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={form.submit}
      aria-label={contactPage.heading}
      className="relative flex flex-col gap-5"
    >
      <Input
        tone="parchment"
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
        name="message"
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

      {form.formError ? (
        <p role="alert" className="flex items-start gap-2 text-sm font-medium text-ink-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {form.formError}
        </p>
      ) : null}

      <Button type="submit" variant="ink" size="lg" loading={loading} className="w-full">
        {contactPage.submit}
      </Button>

      {/* Always in the DOM so screen readers pick up the change from empty to "sending". */}
      <p role="status" aria-live="polite" className="min-h-5 text-center text-sm text-ink-muted">
        {loading ? contactPage.submitting : ""}
      </p>

      <p className="text-center text-sm text-ink-muted">{contactPage.privacyNote}</p>
    </form>
  );
}
