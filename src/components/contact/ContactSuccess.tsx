"use client";

import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/Button";
import { CircleCheck } from "@/components/ui/icons";
import { contactPage } from "@/content/contact";

export interface ContactSuccessProps {
  onReset: () => void;
}

/** Replaces the form after a successful send. Focus moves to the heading so it is announced. */
export function ContactSuccess({ onReset }: ContactSuccessProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div role="status" className="flex flex-col items-center gap-4 py-8 text-center">
      <CircleCheck aria-hidden className="size-12 text-ink" />
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="font-serif text-2xl font-semibold text-ink outline-none"
      >
        {contactPage.success.title}
      </h2>
      <p className="max-w-sm text-ink">{contactPage.success.body}</p>
      <Button variant="ink" onClick={onReset}>
        {contactPage.success.again}
      </Button>
    </div>
  );
}
