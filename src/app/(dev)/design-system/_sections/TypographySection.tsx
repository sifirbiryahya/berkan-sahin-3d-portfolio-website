import { DsSection, DsSubheading } from "./DsSection";

const TURKISH_SAMPLE = "Ağaçlar, şiirler ve İstanbul'un ışıkları: ığüşöç ĞÜŞİÖÇ";

/** Class names are written out in full so Tailwind can see them. */
const SCALE = [
  { token: "text-xs", className: "text-xs" },
  { token: "text-sm", className: "text-sm" },
  { token: "text-base", className: "text-base" },
  { token: "text-lg", className: "text-lg" },
  { token: "text-xl", className: "text-xl" },
  { token: "text-2xl", className: "text-2xl" },
  { token: "text-3xl", className: "text-3xl" },
  { token: "text-4xl", className: "text-4xl" },
  { token: "text-5xl", className: "text-5xl" },
  { token: "text-display", className: "text-display" },
] as const;

export function TypographySection() {
  return (
    <DsSection
      id="tipografi"
      title="Yazı Tipleri"
      description="Başlıklar Playfair Display (serif), gövde Inter (sans-serif). İkisi de latin-ext alt kümesiyle yüklenir; ğ ş ı İ ö ç ü gerçek yazı tipiyle çizilir."
    >
      <div className="grid gap-8 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <DsSubheading>Başlık Fontu: Playfair Display (Serif)</DsSubheading>
          <p className="font-serif text-5xl text-foreground">Aa Bb Cc</p>
          <p className="font-serif text-2xl text-foreground">{TURKISH_SAMPLE}</p>
        </div>
        <div className="flex flex-col gap-2">
          <DsSubheading>Gövde Fontu: Inter (Sans-serif)</DsSubheading>
          <p className="text-5xl text-foreground">Aa Bb Cc</p>
          <p className="text-base text-foreground">{TURKISH_SAMPLE}</p>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <DsSubheading>Ölçek (başlıklar serif, gövde sans)</DsSubheading>
        <ul className="flex flex-col divide-y divide-border">
          {SCALE.map((step) => (
            <li
              key={step.token}
              className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:gap-6"
            >
              <span className="w-28 shrink-0 text-xs text-foreground-muted">{step.token}</span>
              <span className={`${step.className} font-serif text-foreground`}>
                Hayaller, planlar ve sürekli gelişen bir yolculuk
              </span>
            </li>
          ))}
        </ul>
      </div>
    </DsSection>
  );
}
