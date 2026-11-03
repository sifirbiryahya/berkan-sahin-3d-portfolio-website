import { describe, expect, it } from "vitest";

import {
  composite,
  contrastRatio,
  parseHex,
  parseThemeTokens,
  resolveColor,
  resolveToken,
} from "./contrast";

describe("contrastRatio", () => {
  it("is 21:1 for black on white and 1:1 for identical colours", () => {
    const black = parseHex("#000000");
    const white = parseHex("#ffffff");

    expect(contrastRatio(black, white)).toBeCloseTo(21, 5);
    expect(contrastRatio(white, white)).toBe(1);
  });

  it("matches the known value for the brand blue on the brand background", () => {
    const ratio = contrastRatio(parseHex("#1e3aba"), parseHex("#0b1220"));

    expect(ratio).toBeGreaterThan(2.0);
    expect(ratio).toBeLessThan(2.2);
  });
});

describe("parseHex", () => {
  it("accepts short and long forms and rejects anything else", () => {
    expect(parseHex("#fff")).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHex("#0B1220")).toEqual({ r: 11, g: 18, b: 32 });
    expect(() => parseHex("rgb(0 0 0)")).toThrow();
  });
});

describe("composite", () => {
  it("blends a colour over a backdrop by its alpha", () => {
    const result = composite(parseHex("#000000"), 0.5, parseHex("#ffffff"));

    expect(result).toEqual({ r: 128, g: 128, b: 128 });
  });
});

describe("token parsing", () => {
  const css = `
    /* --color-ignored: #000000; */
    @theme { --color-base: #112233; --alias: var(--color-base); --shadow: 0 1px
      2px rgb(0 0 0 / 0.5); }
  `;

  it("reads declarations, skips comments and follows aliases", () => {
    const tokens = parseThemeTokens(css);

    expect(tokens.has("--color-ignored")).toBe(false);
    expect(resolveToken(tokens, "--alias")).toBe("#112233");
    expect(resolveColor(tokens, "--alias")).toEqual({ r: 17, g: 34, b: 51 });
  });

  it("fails loudly on unknown tokens", () => {
    expect(() => resolveToken(parseThemeTokens(css), "--missing")).toThrow(/Unknown token/);
  });
});
