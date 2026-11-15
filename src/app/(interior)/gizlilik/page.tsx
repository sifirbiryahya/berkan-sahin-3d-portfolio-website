import Link from "next/link";

import { InteriorPage } from "@/components/interior/InteriorPage";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { PlaceholderBadge } from "@/components/ui/PlaceholderBadge";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { ROUTES } from "@/config/routes";
import { privacy } from "@/content/privacy";
import { formatLongDate } from "@/lib/formatDate";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: privacy.heading,
  description:
    "Berkan Şahin'in sitesinde kişisel bilgilerinize ne olduğu: iletişim formu, ayarlar, çerezler ve haklarınız.",
  path: ROUTES.privacy,
});

export default function PrivacyPage() {
  return (
    // Not one of the four houses: it borrows the contact house's backdrop and, as a subpage, never
    // offers or shows a walkable room (docs/adr/0015). No menu item is active here.
    <InteriorPage house="contact" subpage>
      <GlassPanel as="article" aria-labelledby="privacy-heading" padding="lg" className="max-w-3xl">
        <header>
          <h1
            id="privacy-heading"
            className="flex flex-wrap items-center gap-3 font-serif text-4xl font-semibold text-foreground"
          >
            {privacy.heading}
            {privacy.placeholder ? <PlaceholderBadge /> : null}
          </h1>
          <p className="mt-2 text-foreground">{privacy.intro}</p>
        </header>

        <div className="mt-8 space-y-8">
          {privacy.sections.map((section) => (
            <section key={section.id} aria-labelledby={`privacy-${section.id}`}>
              <SectionHeading id={`privacy-${section.id}`}>{section.heading}</SectionHeading>
              <div className="mt-3 max-w-prose space-y-3 text-foreground">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-8 max-w-prose text-foreground">
          {privacy.requests.text}{" "}
          <Link
            href={ROUTES.contact}
            prefetch={false}
            className="font-medium text-link underline underline-offset-4 hover:text-foreground focus-visible:rounded-sm"
          >
            {privacy.requests.linkLabel}
          </Link>
        </p>

        <p className="mt-6 border-t border-border pt-4 text-sm text-foreground-muted">
          {privacy.updatedLabel}:{" "}
          <time dateTime={privacy.updatedAt}>{formatLongDate(privacy.updatedAt)}</time>
        </p>
      </GlassPanel>
    </InteriorPage>
  );
}
