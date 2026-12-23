import { ExternalLink, ModelCreditList } from "@/components/credits/ModelCreditList";
import { InteriorPage } from "@/components/interior/InteriorPage";
import { FocusAfterSettingsLink } from "@/components/settings/FocusAfterSettingsLink";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { ROUTES } from "@/config/routes";
import { MODEL_CREDITS, modelCreditsPage } from "@/content/modelCredits";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: modelCreditsPage.heading,
  description:
    "Sitedeki spor salonu aletlerinin ve lunaparkın 3D modellerinin kaynakları: başlık, yazar ve CC BY 4.0 lisansı.",
  path: ROUTES.credits,
});

export default function ModelCreditsPage() {
  return (
    // Not one of the four houses: like the privacy page, a subpage that borrows a house's backdrop
    // and never offers a walkable room (docs/adr/0015). No menu item is active here.
    <InteriorPage house="about" subpage>
      <FocusAfterSettingsLink />
      <GlassPanel as="article" aria-labelledby="credits-heading" padding="lg" className="max-w-3xl">
        <header>
          <h1 id="credits-heading" className="font-serif text-4xl font-semibold text-foreground">
            {modelCreditsPage.heading}
          </h1>
          <p className="mt-2 max-w-prose text-foreground">{modelCreditsPage.intro}</p>
          <p className="mt-2 text-foreground">
            {modelCreditsPage.licenceIntro}{" "}
            <ExternalLink href={modelCreditsPage.licence.url}>
              {modelCreditsPage.licence.label}
            </ExternalLink>
          </p>
        </header>

        <div className="mt-6">
          <ModelCreditList credits={MODEL_CREDITS} />
        </div>

        <p className="mt-6 max-w-prose border-t border-border pt-4 text-sm text-foreground-muted">
          {modelCreditsPage.otherModels}
        </p>
      </GlassPanel>
    </InteriorPage>
  );
}
