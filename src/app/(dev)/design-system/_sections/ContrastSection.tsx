import { CONTRAST_PAIRS, TEXT_MIN_RATIO } from "@/config/contrast-pairs";
import {
  composite,
  evaluatePair,
  pairPasses,
  resolveColor,
  resolveToken,
  WHITE,
  type ContrastPair,
  type Rgb,
  type TokenMap,
} from "@/lib/contrast";

import { DsSection } from "./DsSection";

function toCss({ r, g, b }: Rgb): string {
  return `rgb(${r} ${g} ${b})`;
}

/** The colour the pair's background really is (a panel over white for the glass pairs). */
function backgroundCss(tokens: TokenMap, pair: ContrastPair): string {
  const solid = resolveColor(tokens, pair.background);
  if (pair.translucentOverWhite === undefined) {
    return toCss(solid);
  }
  return toCss(composite(solid, Number(resolveToken(tokens, pair.translucentOverWhite)), WHITE));
}

/**
 * Passing text pairs show a text sample. Non-text pairs (focus ring, control border) and the
 * documented failures show a plain colour dot: a deliberately failing text sample would be a
 * real contrast violation on this page.
 */
function isTextSample(pair: ContrastPair): boolean {
  return pair.minRatio === TEXT_MIN_RATIO && pair.expectedToFail !== true;
}

function statusOf(pair: ContrastPair, ratio: number): { text: string; ok: boolean } {
  if (pair.expectedToFail) {
    return { text: "Bulgu: bu çift kullanılmaz", ok: false };
  }
  return pairPasses(pair, ratio) ? { text: "Geçti", ok: true } : { text: "Başarısız", ok: false };
}

export function ContrastSection({ tokens }: { tokens: TokenMap }) {
  const rows = CONTRAST_PAIRS.map((pair) => {
    const ratio = evaluatePair(tokens, pair);
    return { pair, ratio, status: statusOf(pair, ratio) };
  });

  return (
    <DsSection
      id="kontrast"
      title="Kontrast Raporu (WCAG 2.2 AA)"
      description="Metin için en az 4.5:1, kullanıcı arayüzü bileşenleri ve odak göstergesi için 3:1. Aynı liste testlerde de koşulur; değerler tokens.css'ten hesaplanır."
    >
      {/* A horizontally scrollable region must be keyboard-focusable (axe: scrollable-region-focusable). */}
      <div
        role="region"
        aria-label="Kontrast tablosu"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className="overflow-x-auto rounded-lg border border-border"
      >
        <table className="w-full min-w-176 border-collapse text-left text-sm">
          <caption className="sr-only">Renk çiftleri, kontrast oranları ve AA sonucu</caption>
          <thead className="bg-surface text-foreground-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Kullanım
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Örnek
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Oran
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Gereken
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Sonuç
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map(({ pair, ratio, status }) => (
              <tr key={pair.id}>
                <th scope="row" className="px-4 py-3 font-normal text-foreground">
                  {pair.usage}
                </th>
                <td className="px-4 py-3">
                  <span
                    aria-hidden
                    className="inline-flex h-8 min-w-12 items-center justify-center rounded-md border border-border-strong px-3 font-semibold"
                    style={{ backgroundColor: backgroundCss(tokens, pair) }}
                  >
                    {isTextSample(pair) ? (
                      <span style={{ color: `var(${pair.foreground})` }}>Aa</span>
                    ) : (
                      <span
                        className="size-3.5 rounded-full"
                        style={{ backgroundColor: `var(${pair.foreground})` }}
                      />
                    )}
                  </span>
                </td>
                <td className="px-4 py-3 text-foreground tabular-nums">{ratio.toFixed(2)}:1</td>
                <td className="px-4 py-3 text-foreground-muted tabular-nums">{pair.minRatio}:1</td>
                <td className="px-4 py-3">
                  <span className={status.ok ? "text-accent" : "text-danger"}>
                    <span aria-hidden>{status.ok ? "✓ " : "✕ "}</span>
                    {status.text}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="max-w-prose space-y-2 text-foreground-muted">
        <p>
          <strong className="text-foreground">Bulgu:</strong> #1E3ABA koyu zeminde 2.1:1 verir. Yazı
          rengi (4.5:1) ve kenarlık/odak halkası (3:1) için yetersizdir. Mavi yalnızca dolgu olarak
          kullanılır; üstüne açık yazı gelir (7.2:1).
        </p>
        <p>
          <strong className="text-foreground">Çözüm:</strong> Koyu zeminde mavi bir ton gerekirse{" "}
          <code className="text-foreground">primary-300</code> (link rengi) kullanılır. Odak halkası
          amberdir.
        </p>
      </div>
    </DsSection>
  );
}
