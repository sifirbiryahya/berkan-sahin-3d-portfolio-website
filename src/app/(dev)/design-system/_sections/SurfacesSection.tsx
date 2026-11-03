import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { Check, Info, TriangleAlert } from "@/components/ui/icons";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ROUTES } from "@/config/routes";

import { DsSection, DsSubheading } from "./DsSection";

const SKILLS = [
  { label: "JavaScript", value: 90 },
  { label: "TypeScript", value: 85 },
  { label: "React", value: 80 },
  { label: "Next.js", value: 75 },
  { label: "UI/UX", value: 70 },
] as const;

const POSTS = [
  {
    title: "Yeni Bir Başlangıç",
    date: "12 Nisan 2025",
    dateTime: "2025-04-12",
    excerpt: "Hayat bazen en güzel sürprizlerini beklemediğin anda sunar...",
    gradient: "from-primary-700 via-primary-500 to-secondary-500",
  },
  {
    title: "Doğa ve İnsan",
    date: "8 Nisan 2025",
    dateTime: "2025-04-08",
    excerpt: "Doğayla geçirdiğim bir an, her şeye yeniden başlamamı sağladı.",
    gradient: "from-accent-800 via-accent-500 to-primary-300",
  },
] as const;

/** Photo-like backdrop so the glass blur and scrim are visible. */
const BACKDROP =
  "bg-[radial-gradient(circle_at_20%_30%,var(--color-secondary-400),transparent_45%),radial-gradient(circle_at_80%_60%,var(--color-primary-400),transparent_50%),linear-gradient(135deg,var(--color-accent-700),var(--color-primary-800))]";

function CardCover({ gradient }: { gradient: string }) {
  return <div aria-hidden className={`size-full bg-linear-to-br ${gradient}`} />;
}

export function SurfacesSection() {
  return (
    <DsSection
      id="yuzeyler"
      title="Cam Panel, Kart, Yetenek Çubuğu ve Rozet"
      description="Cam panelin saydamlığı bir token'dır; arkası tamamen beyaz olsa bile metin AA'yı korur. İşletim sisteminde 'saydamlığı azalt' açıksa panel bilerek neredeyse opak çizilir (prefers-reduced-transparency)."
    >
      <div className="flex flex-col gap-3">
        <DsSubheading>GlassPanel</DsSubheading>
        <div className={`rounded-2xl p-6 sm:p-10 ${BACKDROP}`}>
          <GlassPanel as="section" aria-label="Cam panel örneği" padding="lg" className="max-w-md">
            <h3 className="font-serif text-2xl text-foreground">CV</h3>
            <p className="mt-2 text-foreground-muted">Eğitim, deneyim ve yeteneklerim</p>
            <p className="mt-4 text-secondary">Koyu, yarı saydam ve bulanık yüzey.</p>
          </GlassPanel>
        </div>
      </div>

      <div className="grid gap-10 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <DsSubheading>ProgressBar (yetenek çubuğu)</DsSubheading>
          <GlassPanel>
            <ul className="flex flex-col gap-4">
              {SKILLS.map((skill) => (
                <li key={skill.label}>
                  <ProgressBar label={skill.label} value={skill.value} />
                </li>
              ))}
            </ul>
          </GlassPanel>
        </div>

        <div className="flex flex-col gap-3">
          <DsSubheading>Badge</DsSubheading>
          <div className="flex flex-wrap items-center gap-3">
            <Badge>Nötr</Badge>
            <Badge variant="primary">Ana</Badge>
            <Badge variant="secondary">
              <Info className="size-3" aria-hidden />
              Yeni
            </Badge>
            <Badge variant="accent">
              <Check className="size-3" aria-hidden />
              Yayında
            </Badge>
            <Badge variant="danger">
              <TriangleAlert className="size-3" aria-hidden />
              Hata
            </Badge>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <DsSubheading>Card (paylaşım kartı): bağlantılı ve statik</DsSubheading>
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {POSTS.map((post) => (
            <li key={post.title}>
              <Card
                title={post.title}
                href={ROUTES.cv}
                date={post.date}
                dateTime={post.dateTime}
                excerpt={post.excerpt}
                media={<CardCover gradient={post.gradient} />}
                headingLevel={4}
              />
            </li>
          ))}
          <li>
            <Card
              title="Teknoloji ve Gelecek"
              date="3 Nisan 2025"
              dateTime="2025-04-03"
              excerpt="Statik kart: bağlantı yok, tek odak noktası yok."
              media={<CardCover gradient="from-primary-900 via-primary-500 to-accent-400" />}
              headingLevel={4}
            />
          </li>
        </ul>
      </div>
    </DsSection>
  );
}
