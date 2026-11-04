import type { ComponentPropsWithoutRef } from "react";

import { cx } from "@/lib/cx";

type ParchmentElement = "div" | "section" | "article" | "aside";
type ParchmentPadding = "md" | "lg";

const PADDING: Record<ParchmentPadding, string> = {
  md: "p-5 sm:p-7",
  lg: "p-6 sm:p-10",
};

/** Pin heads in the top corners: decoration only. */
const PIN_STYLES =
  "pointer-events-none absolute top-3 size-2.5 rounded-full bg-ink-muted shadow-[0_1px_2px_rgb(0_0_0/0.4)]";

export interface ParchmentPanelProps extends ComponentPropsWithoutRef<"div"> {
  as?: ParchmentElement;
  padding?: ParchmentPadding;
}

/**
 * A sheet of aged paper pinned to the wall (the contact form). Text on it uses the ink colours and
 * the form controls take `tone="parchment"`; focus rings inside turn dark through
 * `data-surface="parchment"` (globals.css) because amber is unreadable on cream.
 */
export function ParchmentPanel({
  as: Element = "div",
  padding = "lg",
  className,
  children,
  ...rest
}: ParchmentPanelProps) {
  return (
    <Element
      {...rest}
      data-surface="parchment"
      className={cx("relative rounded-lg parchment-surface text-ink", PADDING[padding], className)}
    >
      <span aria-hidden className={cx(PIN_STYLES, "left-4")} />
      <span aria-hidden className={cx(PIN_STYLES, "right-4")} />
      {children}
    </Element>
  );
}
