import { AboutFacts } from "@/components/about/AboutFacts";
import { MoreInfo } from "@/components/about/MoreInfo";
import { PolaroidPhoto } from "@/components/about/PolaroidPhoto";
import { InteriorPage } from "@/components/interior/InteriorPage";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { User } from "@/components/ui/icons";
import { ROUTES } from "@/config/routes";
import { about } from "@/content/about";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: about.heading,
  description:
    "Berkan Şahin kimdir? Hayalleri olan, öğrenmeyi ve keşfetmeyi seven, teknolojiye ilgili biri.",
  path: ROUTES.about,
});

export default function AboutPage() {
  return (
    <InteriorPage house="about">
      <div className="flex flex-col items-center gap-8 lg:flex-row lg:items-center lg:gap-0">
        <GlassPanel
          as="section"
          aria-labelledby="about-heading"
          padding="lg"
          className="w-full max-w-md lg:pr-12"
        >
          <h1
            id="about-heading"
            className="flex items-center gap-3 font-serif text-3xl font-semibold text-foreground"
          >
            <User aria-hidden className="size-7 shrink-0 text-secondary" />
            <span className="min-w-0">{about.heading}</span>
          </h1>
          <p className="mt-5 font-semibold text-foreground">{about.greeting}</p>
          <p className="mt-2 text-foreground">{about.intro}</p>
          <div className="mt-6 border-t border-border pt-5">
            <AboutFacts facts={about.facts} />
          </div>
          <div className="mt-6">
            <MoreInfo
              buttonLabel={about.more.buttonLabel}
              paragraphs={about.more.paragraphs}
              placeholder={about.more.placeholder}
            />
          </div>
        </GlassPanel>
        <PolaroidPhoto alt={about.photo.alt} className="lg:-ml-6" />
      </div>
    </InteriorPage>
  );
}
