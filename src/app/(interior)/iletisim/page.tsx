import { ComingSoon } from "@/components/interior/ComingSoon";
import { InteriorPage } from "@/components/interior/InteriorPage";
import { ROUTES } from "@/config/routes";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "İletişim",
  description: "Berkan Şahin ile iletişime geçmek için form yakında burada.",
  path: ROUTES.contact,
  noindex: true,
});

/** Placeholder until the contact form arrives (stage 3). */
export default function ContactPage() {
  return (
    <InteriorPage house="contact">
      <ComingSoon title="İletişim" />
    </InteriorPage>
  );
}
