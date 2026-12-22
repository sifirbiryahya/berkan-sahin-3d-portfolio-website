import type { ReactNode } from "react";

import { cx } from "@/lib/cx";

import { modelCreditsPage, type ModelCredit } from "@/content/modelCredits";

const LINK_CLASS =
  "inline-block py-1 font-medium text-link underline underline-offset-4 hover:text-foreground focus-visible:rounded-sm";

/** An outside link: a new tab, no opener and no referrer, announced for screen readers. */
function ExternalLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cx(LINK_CLASS, className)}>
      {children}
      <span className="sr-only"> {modelCreditsPage.newTab}</span>
    </a>
  );
}

/**
 * The credits of the CC BY models (docs/adr/0023): for each source its title (linked to its page),
 * its author (linked to the profile), the licence (linked to its text) and the note that it was
 * changed.
 */
export function ModelCreditList({ credits }: { credits: readonly ModelCredit[] }) {
  return (
    <ul aria-label={modelCreditsPage.listLabel} className="divide-y divide-border">
      {credits.map((credit) => (
        <li key={credit.source} className="py-3 text-foreground">
          <ExternalLink href={credit.source}>{credit.title}</ExternalLink>
          <span className="text-foreground-muted"> · {modelCreditsPage.byLabel}: </span>
          {credit.authorUrl ? (
            <ExternalLink href={credit.authorUrl}>{credit.author}</ExternalLink>
          ) : (
            credit.author
          )}
          <span className="text-foreground-muted"> · </span>
          <ExternalLink href={modelCreditsPage.licence.url} className="whitespace-nowrap">
            {modelCreditsPage.licence.label}
          </ExternalLink>
          <span className="text-foreground-muted"> · {modelCreditsPage.modifiedNote}</span>
        </li>
      ))}
    </ul>
  );
}
