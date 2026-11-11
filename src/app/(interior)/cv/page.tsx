import { ContactBlock } from "@/components/cv/ContactBlock";
import { EducationList } from "@/components/cv/EducationList";
import { ExperienceTimeline } from "@/components/cv/ExperienceTimeline";
import { HobbyList } from "@/components/cv/HobbyList";
import { ProfileSummary } from "@/components/cv/ProfileSummary";
import { SkillList } from "@/components/cv/SkillList";
import { InteriorPage } from "@/components/interior/InteriorPage";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { Download } from "@/components/ui/icons";
import { PlaceholderBadge } from "@/components/ui/PlaceholderBadge";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { ROUTES } from "@/config/routes";
import { CV_DOWNLOAD } from "@/config/site";
import { cv } from "@/content/cv";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: cv.heading,
  description:
    "Berkan Şahin'in özgeçmişi: eğitim, staj deneyimi ve yetenekleri. CV'yi PDF olarak indirebilirsiniz.",
  path: ROUTES.cv,
});

export default function CvPage() {
  return (
    <InteriorPage house="cv">
      <GlassPanel as="div" padding="lg">
        <header>
          <h1 className="font-serif text-4xl font-semibold text-foreground">{cv.heading}</h1>
          <p className="mt-1 text-foreground">{cv.subtitle}</p>
        </header>

        <div className="mt-8 grid gap-10 md:grid-cols-2 md:gap-8 lg:gap-12">
          <ProfileSummary profile={cv.profile} />
          <section aria-labelledby="cv-contact">
            <SectionHeading id="cv-contact">İletişim</SectionHeading>
            <div className="mt-4">
              <ContactBlock profile={cv.profile} />
            </div>
          </section>
        </div>

        <div className="mt-10 grid gap-10 md:grid-cols-2 md:gap-8 lg:gap-12">
          <div className="space-y-10">
            <section aria-labelledby="cv-education">
              <SectionHeading
                id="cv-education"
                badge={cv.education.placeholder ? <PlaceholderBadge /> : null}
              >
                Eğitim
              </SectionHeading>
              <div className="mt-4">
                <EducationList items={cv.education.items} />
              </div>
            </section>

            <section aria-labelledby="cv-experience">
              <SectionHeading
                id="cv-experience"
                badge={cv.experience.placeholder ? <PlaceholderBadge /> : null}
              >
                Deneyim
              </SectionHeading>
              <div className="mt-4">
                <ExperienceTimeline items={cv.experience.items} />
              </div>
            </section>

            <section aria-labelledby="cv-hobbies">
              <SectionHeading
                id="cv-hobbies"
                badge={cv.hobbies.placeholder ? <PlaceholderBadge /> : null}
              >
                İlgi Alanları
              </SectionHeading>
              <div className="mt-4">
                <HobbyList items={cv.hobbies.items} />
              </div>
            </section>
          </div>

          <section aria-labelledby="cv-skills">
            <SectionHeading
              id="cv-skills"
              badge={cv.skills.placeholder ? <PlaceholderBadge /> : null}
            >
              Yetenekler
            </SectionHeading>
            <div className="mt-4">
              <SkillList groups={cv.skills.items} />
            </div>
          </section>
        </div>

        <div className="mt-10 flex justify-end">
          {/* A plain anchor: the PDF is a static file, not a route. */}
          <a
            href={CV_DOWNLOAD.href}
            download={CV_DOWNLOAD.fileName}
            className={buttonStyles({ variant: "secondary" })}
          >
            <Download aria-hidden className="size-4" />
            CV&apos;yi İndir
          </a>
        </div>
      </GlassPanel>
    </InteriorPage>
  );
}
