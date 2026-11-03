import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BrandLockup } from "@/components/brand/BrandLockup";
import { MAIN_CONTENT_ID } from "@/config/site";
import { parseThemeTokens } from "@/lib/contrast";

import { BrandSection } from "./_sections/BrandSection";
import { ButtonsSection } from "./_sections/ButtonsSection";
import { ColorSection } from "./_sections/ColorSection";
import { ContrastSection } from "./_sections/ContrastSection";
import { FormsSection } from "./_sections/FormsSection";
import { ScaleSection } from "./_sections/ScaleSection";
import { SurfacesSection } from "./_sections/SurfacesSection";
import { TypographySection } from "./_sections/TypographySection";

export const metadata: Metadata = {
  title: "Tasarım Sistemi",
};

const SECTION_LINKS = [
  { href: "#renk", label: "Renk" },
  { href: "#tipografi", label: "Yazı tipi" },
  { href: "#olcek", label: "Ölçekler" },
  { href: "#dugmeler", label: "Düğmeler" },
  { href: "#form", label: "Form" },
  { href: "#yuzeyler", label: "Yüzeyler" },
  { href: "#marka", label: "Marka" },
  { href: "#kontrast", label: "Kontrast" },
] as const;

/** Reads the single source of truth once per request (this route only exists in development). */
function loadTokens() {
  return parseThemeTokens(readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8"));
}

export default function DesignSystemPage() {
  // The layout guards this route too; checking here keeps the file read from ever running in
  // production, even where src/ is not shipped with the deployment.
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  const tokens = loadTokens();

  return (
    <main
      id={MAIN_CONTENT_ID}
      tabIndex={-1}
      className="mx-auto flex max-w-content flex-col gap-12 px-gutter py-10 sm:px-8 sm:py-14"
    >
      <header className="flex flex-col gap-6">
        <BrandLockup />
        <div className="flex flex-col gap-3">
          <h1 className="font-serif text-display text-foreground">Tasarım Sistemi ve Genel Stil</h1>
          <p className="max-w-prose text-lg text-foreground-muted">
            Token&apos;lar, bileşenler ve durumları. Bu sayfa yalnızca geliştirme ortamında açılır;
            canlı sitede 404 döner.
          </p>
        </div>
        <nav aria-label="Bu sayfadaki bölümler">
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {SECTION_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="inline-block py-1 text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <ColorSection tokens={tokens} />
      <TypographySection />
      <ScaleSection tokens={tokens} />
      <ButtonsSection />
      <FormsSection />
      <SurfacesSection />
      <BrandSection />
      <ContrastSection tokens={tokens} />
    </main>
  );
}
