import type { TokenMap } from "@/lib/contrast";
import { resolveToken } from "@/lib/contrast";

import { DsSection, DsSubheading } from "./DsSection";

const SPACING_STEPS = [1, 2, 3, 4, 6, 8, 12, 16] as const;

const RADII = [
  { token: "--radius-sm", className: "rounded-sm" },
  { token: "--radius-md", className: "rounded-md" },
  { token: "--radius-lg", className: "rounded-lg" },
  { token: "--radius-xl", className: "rounded-xl" },
  { token: "--radius-2xl", className: "rounded-2xl" },
  { token: "full", className: "rounded-full" },
] as const;

const SHADOWS = [
  { token: "--shadow-raised", className: "shadow-raised" },
  { token: "--shadow-glass", className: "shadow-glass" },
  { token: "--shadow-glow-secondary", className: "shadow-glow-secondary" },
] as const;

const BLURS = [
  { token: "--blur-glass-sm", className: "backdrop-blur-glass-sm" },
  { token: "--blur-glass", className: "backdrop-blur-glass" },
  { token: "--blur-glass-lg", className: "backdrop-blur-glass-lg" },
] as const;

const Z_INDEX = [
  "--z-base",
  "--z-raised",
  "--z-sticky",
  "--z-overlay",
  "--z-modal",
  "--z-popover",
  "--z-tooltip",
  "--z-skip-link",
] as const;

const MOTION = [
  "--duration-fast",
  "--duration-base",
  "--duration-slow",
  "--ease-out-soft",
] as const;

export function ScaleSection({ tokens }: { tokens: TokenMap }) {
  return (
    <DsSection
      id="olcek"
      title="Boşluk, Yarıçap, Gölge, Blur, Katman ve Hareket"
      description="4 px tabanlı boşluk ölçeği. Katman sırası ve süreler de token'dır; bileşenlerde sayı yazılmaz."
    >
      <div className="flex flex-col gap-3">
        <DsSubheading>Boşluk (4 px taban: --spacing)</DsSubheading>
        <ul className="flex flex-col gap-2">
          {SPACING_STEPS.map((step) => (
            <li key={step} className="flex items-center gap-4 text-sm">
              <span className="w-16 text-foreground-muted">{`spacing ${step}`}</span>
              <span
                aria-hidden
                className="h-4 rounded-sm bg-secondary"
                style={{ width: `calc(var(--spacing) * ${step})` }}
              />
              <span className="text-foreground-muted">{`${step * 4} px`}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        <DsSubheading>Yarıçap</DsSubheading>
        <ul className="grid grid-cols-3 gap-4 sm:grid-cols-6">
          {RADII.map((radius) => (
            <li key={radius.token} className="flex flex-col items-center gap-2 text-xs">
              <span
                aria-hidden
                className={`size-16 border border-secondary bg-surface-raised ${radius.className}`}
              />
              <span className="text-foreground-muted">{radius.token.replace("--radius-", "")}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        <DsSubheading>Gölge</DsSubheading>
        <ul className="grid gap-6 sm:grid-cols-3">
          {SHADOWS.map((shadow) => (
            <li key={shadow.token} className="flex flex-col gap-2 text-xs">
              <span
                aria-hidden
                className={`block h-20 rounded-lg bg-surface-raised ${shadow.className}`}
              />
              <span className="text-foreground-muted">{shadow.token}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        <DsSubheading>Blur (renkli zemin üstünde)</DsSubheading>
        <ul className="grid gap-4 sm:grid-cols-3">
          {BLURS.map((blur) => (
            <li
              key={blur.token}
              className="relative flex h-28 items-end overflow-hidden rounded-lg bg-linear-to-br from-primary-500 via-secondary-600 to-accent-600"
            >
              <span aria-hidden className="absolute inset-0 grid grid-cols-6 opacity-60">
                <span className="bg-background" />
                <span />
                <span className="bg-foreground" />
                <span />
                <span className="bg-background" />
                <span />
              </span>
              <span
                className={`relative w-full bg-background/40 p-2 text-xs text-foreground ${blur.className}`}
              >
                {`${blur.token} = ${resolveToken(tokens, blur.token)}`}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-8 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <DsSubheading>Katman sırası (z-index)</DsSubheading>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
            {Z_INDEX.map((token) => (
              <div key={token} className="contents">
                <dt className="text-foreground-muted">{token}</dt>
                <dd className="text-foreground">{resolveToken(tokens, token)}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex flex-col gap-3">
          <DsSubheading>Hareket</DsSubheading>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
            {MOTION.map((token) => (
              <div key={token} className="contents">
                <dt className="text-foreground-muted">{token}</dt>
                <dd className="text-foreground">{resolveToken(tokens, token)}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-foreground-muted">
            prefers-reduced-motion açıkken tüm geçişler ve animasyonlar kapanır (globals.css).
          </p>
        </div>
      </div>
    </DsSection>
  );
}
