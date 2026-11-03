import type { ReactNode } from "react";

import { cx } from "@/lib/cx";

export interface SectionHeadingProps {
  /** Id of the heading, referenced by the section's `aria-labelledby`. */
  id: string;
  children: ReactNode;
  /** Shown at the end of the line, e.g. a PlaceholderBadge. */
  badge?: ReactNode;
  className?: string | undefined;
}

/** Serif `h2` with a hairline underneath: the heading of a content section. */
export function SectionHeading({ id, children, badge, className }: SectionHeadingProps) {
  return (
    <div
      className={cx(
        "flex items-center justify-between gap-3 border-b border-border pb-2",
        className,
      )}
    >
      <h2 id={id} className="font-serif text-xl font-semibold text-foreground">
        {children}
      </h2>
      {badge}
    </div>
  );
}
