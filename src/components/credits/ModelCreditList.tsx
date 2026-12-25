import type { ReactNode } from "react";

import { groupCredits, modelCreditsPage, type ModelCredit } from "@/content/modelCredits";

const LINK_CLASS =
  "inline-block py-1 font-medium wrap-anywhere text-link underline underline-offset-4 hover:text-foreground focus-visible:rounded-sm";

/** An outside link: a new tab, no opener and no referrer, announced for screen readers. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
      {children}
      <span className="sr-only"> {modelCreditsPage.newTab}</span>
    </a>
  );
}

/**
 * The credits of the CC BY models (docs/adr/0023), under a heading per part of the site: for each
 * source its title (linked to its page) and its author (linked to the profile). The licence and the
 * note that the models were changed hold for every work under a heading, so they are said once there
 * (and describe the list); the link to the licence text stands once, above the lists: the same link
 * in every row would be one more Tab stop per model.
 */
export function ModelCreditList({ credits }: { credits: readonly ModelCredit[] }) {
  return groupCredits(credits).map(({ group, credits: entries }) => {
    const headingId = `credits-${group.id}`;
    const noteId = `${headingId}-licence`;
    return (
      <section key={group.id} className="mt-6 first:mt-0">
        <h2 id={headingId} className="font-serif text-2xl font-semibold text-foreground">
          {group.heading}
        </h2>
        <p id={noteId} className="mt-1 text-sm text-foreground-muted">
          {modelCreditsPage.groupNote}
        </p>
        <ul
          aria-labelledby={headingId}
          aria-describedby={noteId}
          className="divide-y divide-border"
        >
          {entries.map((credit) => (
            <CreditItem key={credit.source} credit={credit} />
          ))}
        </ul>
      </section>
    );
  });
}

function CreditItem({ credit }: { credit: ModelCredit }) {
  return (
    <li className="py-3 text-foreground">
      {/* On a phone the title has a line of its own, so the next one does not start with a dot. */}
      <span className="block sm:inline">
        <ExternalLink href={credit.source}>{credit.title}</ExternalLink>
      </span>
      <span className="text-foreground-muted">
        <span className="hidden sm:inline"> · </span>
        {modelCreditsPage.byLabel}:{" "}
      </span>
      {credit.authorUrl ? (
        <ExternalLink href={credit.authorUrl}>{credit.author}</ExternalLink>
      ) : (
        credit.author
      )}
    </li>
  );
}
