import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Owner's palette rule (2026-11-25): no pink, no purple/violet/lilac, no pastel peach.
 * Scans every hex literal in src/config and fails on forbidden hues.
 */

const CONFIG_DIR = join(process.cwd(), "src", "config");

/** Blue-violet to magenta/pink band (degrees); navy and cobalt sit below 240. */
const PURPLE_HUE_MIN = 255;
const PURPLE_HUE_MAX = 345;
const PURPLE_MIN_SATURATION = 0.25;
const PURPLE_MIN_LIGHTNESS = 0.2;

/** Pastel pink/peach band: wraps around red (degrees). */
const PEACH_HUE_MAX = 30;
const PEACH_MIN_SATURATION = 0.35;
const PEACH_MIN_LIGHTNESS = 0.75;

/**
 * Exact "file:hex" allowlist. Every entry needs a reason.
 * Paths are relative to src/config, forward slashes, hex lowercase six digits.
 */
const ALLOWLIST: Record<string, string> = {
  // House exteriors must not change (owner decision). These roof tints multiply a terracotta texture.
  "builders.ts:#ffe9d6":
    "house roof tint multiplies a terracotta texture; house exteriors stay as is",
  "builders.ts:#ffd9c4":
    "house roof tint multiplies a terracotta texture; house exteriors stay as is",
  "builders.ts:#fff0e0":
    "house roof tint multiplies a terracotta texture; house exteriors stay as is",
  "builders.ts:#f2c9b0":
    "house roof tint multiplies a terracotta texture; house exteriors stay as is",
};

interface HexHit {
  readonly file: string;
  readonly line: number;
  readonly hex: string;
}

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...listTsFiles(full));
    } else if (name.endsWith(".ts") && !name.endsWith("noPink.test.ts")) {
      out.push(full);
    }
  }
  return out;
}

function expandHex(raw: string): string {
  const digits = raw.slice(1).toLowerCase();
  if (digits.length === 3) {
    return `#${digits
      .split("")
      .map((c) => c + c)
      .join("")}`;
  }
  return `#${digits}`;
}

function toHsl(hex: string): { h: number; s: number; l: number } {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s, l };
}

function isForbidden(hex: string): boolean {
  const { h, s, l } = toHsl(hex);
  const purple =
    h >= PURPLE_HUE_MIN &&
    h <= PURPLE_HUE_MAX &&
    s > PURPLE_MIN_SATURATION &&
    l > PURPLE_MIN_LIGHTNESS;
  const peach =
    (h > PURPLE_HUE_MAX || h <= PEACH_HUE_MAX) &&
    s > PEACH_MIN_SATURATION &&
    l > PEACH_MIN_LIGHTNESS;
  return purple || peach;
}

function collectHits(): HexHit[] {
  const hits: HexHit[] = [];
  const hexPattern = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
  for (const file of listTsFiles(CONFIG_DIR)) {
    const rel = relative(CONFIG_DIR, file).split("\\").join("/");
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((text, index) => {
      for (const match of text.matchAll(hexPattern)) {
        hits.push({ file: rel, line: index + 1, hex: expandHex(match[0]) });
      }
    });
  }
  return hits;
}

describe("palette guard: no pink, purple or pastel peach in src/config", () => {
  it("finds hex literals to scan", () => {
    expect(collectHits().length).toBeGreaterThan(100);
  });

  it("has no forbidden hex colours outside the allowlist", () => {
    const offenders = collectHits().filter(
      (hit) => isForbidden(hit.hex) && !(`${hit.file}:${hit.hex}` in ALLOWLIST),
    );
    const message = offenders.map((hit) => `${hit.file}:${hit.line}:${hit.hex}`).join("\n");
    expect(offenders, `Forbidden pink/purple/peach colours:\n${message}`).toEqual([]);
  });

  it("keeps every allowlist entry in use", () => {
    const used = new Set(collectHits().map((hit) => `${hit.file}:${hit.hex}`));
    const stale = Object.keys(ALLOWLIST).filter((key) => !used.has(key));
    expect(stale).toEqual([]);
  });
});
