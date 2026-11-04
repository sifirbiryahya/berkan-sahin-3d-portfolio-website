import { ContactForm } from "@/components/contact/ContactForm";
import { QuoteCard } from "@/components/contact/QuoteCard";
import { InteriorPage } from "@/components/interior/InteriorPage";
import { ParchmentPanel } from "@/components/ui/ParchmentPanel";
import { ROUTES } from "@/config/routes";
import { contactPage } from "@/content/contact";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: contactPage.heading,
  description:
    "Berkan Şahin ile iletişime geçin: ad, e-posta, konu ve mesajınızı iletişim formuyla gönderin.",
  path: ROUTES.contact,
});

export default function ContactPage() {
  return (
    <InteriorPage house="contact">
      <div className="grid items-end gap-8 lg:grid-cols-[1fr_minmax(0,34rem)_1fr]">
        <ParchmentPanel as="section" aria-labelledby="contact-heading" className="lg:col-start-2">
          <header className="mb-6">
            <h1 id="contact-heading" className="font-serif text-3xl font-semibold text-ink">
              {contactPage.heading}
            </h1>
            <p className="mt-1 text-ink-muted">{contactPage.intro}</p>
          </header>
          <ContactForm />
        </ParchmentPanel>

        <div className="lg:col-start-3">
          <QuoteCard />
        </div>
      </div>
    </InteriorPage>
  );
}
