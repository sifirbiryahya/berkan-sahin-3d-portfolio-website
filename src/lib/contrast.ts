/**
 * WCAG 2.x contrast helpers and a tiny reader for the design tokens in `tokens.css`.
 * Pure functions: no DOM, no React, usable from tests, scripts and server components.
 */

export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

const HEX_PATTERN = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const CHANNEL_MAX = 255;
const SRGB_LINEAR_THRESHOLD = 0.03928;
const SRGB_LINEAR_DIVISOR = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_SCALE = 1.055;
const SRGB_GAMMA = 2.4;
const LUMINANCE_WEIGHTS = { r: 0.2126, g: 0.7152, b: 0.0722 } as const;
const LUMINANCE_FLARE = 0.05;
const HEX_RADIX = 16;
const SHORT_HEX_LENGTH = 3;

export function parseHex(hex: string): Rgb {
  const match = HEX_PATTERN.exec(hex.trim());
  const digits = match?.[1];
  if (digits === undefined) {
    throw new Error(`Not a hex colour: "${hex}"`);
  }
  const full =
    digits.length === SHORT_HEX_LENGTH
      ? [...digits].map((digit) => digit + digit).join("")
      : digits;
  const channel = (start: number) => parseInt(full.slice(start, start + 2), HEX_RADIX);
  return { r: channel(0), g: channel(2), b: channel(4) };
}

function linearChannel(value: number): number {
  const scaled = value / CHANNEL_MAX;
  return scaled <= SRGB_LINEAR_THRESHOLD
    ? scaled / SRGB_LINEAR_DIVISOR
    : ((scaled + SRGB_OFFSET) / SRGB_SCALE) ** SRGB_GAMMA;
}

export function relativeLuminance({ r, g, b }: Rgb): number {
  return (
    LUMINANCE_WEIGHTS.r * linearChannel(r) +
    LUMINANCE_WEIGHTS.g * linearChannel(g) +
    LUMINANCE_WEIGHTS.b * linearChannel(b)
  );
}

/** WCAG contrast ratio between two opaque colours, from 1 to 21. */
export function contrastRatio(first: Rgb, second: Rgb): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  return (Math.max(a, b) + LUMINANCE_FLARE) / (Math.min(a, b) + LUMINANCE_FLARE);
}

/** Result of painting `foreground` at `alpha` (0..1) over an opaque `backdrop`. */
export function composite(foreground: Rgb, alpha: number, backdrop: Rgb): Rgb {
  const mix = (top: number, bottom: number) => Math.round(top * alpha + bottom * (1 - alpha));
  return {
    r: mix(foreground.r, backdrop.r),
    g: mix(foreground.g, backdrop.g),
    b: mix(foreground.b, backdrop.b),
  };
}

export type TokenMap = ReadonlyMap<string, string>;

const COMMENT_PATTERN = /\/\*[\s\S]*?\*\//g;
const DECLARATION_PATTERN = /(--[\w-]+)\s*:\s*([^;{}]+);/g;
const VAR_PATTERN = /^var\(\s*(--[\w-]+)\s*\)$/;
const MAX_ALIAS_DEPTH = 8;

/** Reads every `--name: value;` declaration of a stylesheet. Later declarations win. */
export function parseThemeTokens(css: string): TokenMap {
  const tokens = new Map<string, string>();
  for (const match of css.replace(COMMENT_PATTERN, "").matchAll(DECLARATION_PATTERN)) {
    const [, name, value] = match;
    if (name !== undefined && value !== undefined) {
      tokens.set(name, value.trim());
    }
  }
  return tokens;
}

/** Follows `var(--other)` aliases until a literal value is reached. */
export function resolveToken(tokens: TokenMap, name: string): string {
  let current = name;
  for (let depth = 0; depth < MAX_ALIAS_DEPTH; depth += 1) {
    const value = tokens.get(current);
    if (value === undefined) {
      throw new Error(`Unknown token: ${current}`);
    }
    const alias = VAR_PATTERN.exec(value)?.[1];
    if (alias === undefined) {
      return value;
    }
    current = alias;
  }
  throw new Error(`Token alias chain too deep: ${name}`);
}

export function resolveColor(tokens: TokenMap, name: string): Rgb {
  return parseHex(resolveToken(tokens, name));
}

export interface ContrastPair {
  readonly id: string;
  /** Where the pair is used, in Turkish UI terms (shown on /design-system). */
  readonly usage: string;
  /** Token names, e.g. "--color-foreground". */
  readonly foreground: string;
  readonly background: string;
  /** Minimum ratio: 4.5 for text, 3 for UI components and focus indicators. */
  readonly minRatio: number;
  /**
   * When set, `background` is painted at this opacity token over a pure-white backdrop
   * (the worst case behind a translucent panel).
   */
  readonly translucentOverWhite?: string;
  /** Documented failure: the pair must NOT reach `minRatio` (guards the written finding). */
  readonly expectedToFail?: boolean;
}

export const WHITE: Rgb = { r: CHANNEL_MAX, g: CHANNEL_MAX, b: CHANNEL_MAX };

export function evaluatePair(tokens: TokenMap, pair: ContrastPair): number {
  const foreground = resolveColor(tokens, pair.foreground);
  const solid = resolveColor(tokens, pair.background);
  const background =
    pair.translucentOverWhite === undefined
      ? solid
      : composite(solid, Number(resolveToken(tokens, pair.translucentOverWhite)), WHITE);
  return contrastRatio(foreground, background);
}

export function pairPasses(pair: ContrastPair, ratio: number): boolean {
  return pair.expectedToFail === true ? ratio < pair.minRatio : ratio >= pair.minRatio;
}
