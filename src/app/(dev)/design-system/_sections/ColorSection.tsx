import type { TokenMap } from "@/lib/contrast";
import { resolveToken } from "@/lib/contrast";

import { DsSection, DsSubheading } from "./DsSection";

const SCALES = ["primary", "secondary", "accent"] as const;
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

const BRAND = [
  {
    token: "--color-primary-500",
    name: "Ana Renk",
    role: "Mavi: dolgu, yüzey vurgusu (metin değil)",
  },
  { token: "--color-secondary-500", name: "İkincil Renk", role: "Turuncu: eylem, odak halkası" },
  { token: "--color-background", name: "Arka Plan", role: "Koyu: sayfa zemini" },
  { token: "--color-foreground", name: "Yazı Rengi", role: "Açık: gövde metni" },
  { token: "--color-accent-500", name: "Vurgu Rengi", role: "Yeşil: başarı, vurgu" },
] as const;

const SURFACES = [
  "--color-background",
  "--color-surface",
  "--color-surface-raised",
  "--color-foreground",
  "--color-foreground-muted",
  "--color-control-border",
  "--color-danger",
  "--color-danger-surface",
] as const;

const SEMANTIC = [
  "--color-link",
  "--color-ring",
  "--color-on-secondary",
  "--color-on-accent",
  "--color-on-primary",
] as const;

function Swatch({ token, tokens, label }: { token: string; tokens: TokenMap; label?: string }) {
  return (
    <li className="flex flex-col gap-2">
      <span
        aria-hidden
        className="block h-14 rounded-md border border-border-strong"
        style={{ backgroundColor: `var(${token})` }}
      />
      <span className="text-xs text-foreground">{label ?? token.replace("--color-", "")}</span>
      <span className="text-xs text-foreground-muted">{resolveToken(tokens, token)}</span>
    </li>
  );
}

export function ColorSection({ tokens }: { tokens: TokenMap }) {
  return (
    <DsSection
      id="renk"
      title="Genel Tema ve Renk Paleti"
      description="Marka paleti tek kaynaktan gelir: src/styles/tokens.css. Mavi bir dolgu rengidir; koyu zeminde yazı ya da kenarlık olarak yetersizdir (kontrast raporuna bakın)."
    >
      <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        {BRAND.map((item) => (
          <li key={item.token} className="flex flex-col items-center gap-2 text-center">
            <span
              aria-hidden
              className="size-20 rounded-full border border-border-strong"
              style={{ backgroundColor: `var(${item.token})` }}
            />
            <span className="font-medium text-foreground">{item.name}</span>
            <span className="text-sm text-foreground-muted">
              {resolveToken(tokens, item.token)}
            </span>
            <span className="text-xs text-foreground-muted">{item.role}</span>
          </li>
        ))}
      </ul>

      {SCALES.map((scale) => (
        <div key={scale} className="flex flex-col gap-3">
          <DsSubheading>{`${scale} (50-900)`}</DsSubheading>
          <ul className="grid grid-cols-5 gap-3 sm:grid-cols-10">
            {STEPS.map((step) => (
              <Swatch
                key={step}
                token={`--color-${scale}-${step}`}
                tokens={tokens}
                label={String(step)}
              />
            ))}
          </ul>
        </div>
      ))}

      <div className="flex flex-col gap-3">
        <DsSubheading>Yüzeyler ve metin</DsSubheading>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
          {SURFACES.map((token) => (
            <Swatch key={token} token={token} tokens={tokens} />
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        <DsSubheading>Anlamsal roller (palet türevlerine bağlı)</DsSubheading>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {SEMANTIC.map((token) => (
            <Swatch key={token} token={token} tokens={tokens} />
          ))}
        </ul>
      </div>
    </DsSection>
  );
}
