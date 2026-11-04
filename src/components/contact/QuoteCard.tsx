import { GlassPanel } from "@/components/ui/GlassPanel";
import { Mail } from "@/components/ui/icons";
import { contactPage } from "@/content/contact";

/** The pull quote beside the form (docs/design 05, lower right). */
export function QuoteCard() {
  return (
    <GlassPanel as="aside" padding="lg">
      <figure className="flex items-start gap-4">
        <Mail aria-hidden className="mt-1 size-6 shrink-0 text-secondary" />
        <div>
          <blockquote className="font-serif text-xl text-foreground italic">
            <p>&ldquo;{contactPage.quote.text}&rdquo;</p>
          </blockquote>
          <figcaption className="mt-3 text-right text-sm text-foreground-muted">
            &ndash; {contactPage.quote.author}
          </figcaption>
        </div>
      </figure>
    </GlassPanel>
  );
}
