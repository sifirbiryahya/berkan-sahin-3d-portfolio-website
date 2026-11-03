import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { CONTRAST_PAIRS } from "@/config/contrast-pairs";
import { evaluatePair, pairPasses, parseThemeTokens } from "@/lib/contrast";

const tokens = parseThemeTokens(readFileSync(join(__dirname, "tokens.css"), "utf8"));

describe("design token contrast (WCAG 2.2 AA)", () => {
  it.each(CONTRAST_PAIRS.map((pair) => [pair.id, pair] as const))("%s", (_id, pair) => {
    const ratio = evaluatePair(tokens, pair);

    expect(pairPasses(pair, ratio), `${pair.usage}: ${ratio.toFixed(2)}:1`).toBe(true);
  });

  it("keeps the brand palette values from docs/BRIEF.md", () => {
    expect(tokens.get("--color-primary-500")).toBe("#1e3aba");
    expect(tokens.get("--color-secondary-500")).toBe("#f59e0b");
    expect(tokens.get("--color-background")).toBe("#0b1220");
    expect(tokens.get("--color-foreground")).toBe("#e5e7eb");
    expect(tokens.get("--color-accent-500")).toBe("#10b981");
  });
});
