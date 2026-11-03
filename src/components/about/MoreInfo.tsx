"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/Button";
import { ChevronDown } from "@/components/ui/icons";
import { PlaceholderBadge } from "@/components/ui/PlaceholderBadge";
import { cx } from "@/lib/cx";

export interface MoreInfoProps {
  buttonLabel: string;
  paragraphs: readonly string[];
  /** The text is sample content: show the badge. */
  placeholder: boolean;
}

/**
 * "Daha Fazla": a disclosure. The panel stays in the server-rendered HTML (`hidden` while
 * collapsed), so the text is not lost to crawlers.
 */
export function MoreInfo({ buttonLabel, paragraphs, placeholder }: MoreInfoProps) {
  const panelId = useId();
  const [open, setOpen] = useState(false);

  return (
    <div>
      <Button
        variant="secondary"
        size="sm"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        trailingIcon={
          <ChevronDown
            aria-hidden
            className={cx(
              "size-4 transition-transform duration-(--duration-base) motion-reduce:transition-none",
              open && "rotate-180",
            )}
          />
        }
      >
        {buttonLabel}
      </Button>
      <div id={panelId} hidden={!open} className="mt-4 space-y-3 text-foreground">
        {placeholder ? <PlaceholderBadge /> : null}
        {paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
    </div>
  );
}
