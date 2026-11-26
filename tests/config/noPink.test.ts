import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Owner's palette rule (2026-11-25): no pink, no purple/violet/lilac, no pastel peach.
 * Scans the colours the scene can show and fails on forbidden hues:
 * - every hex literal in src/config (`#rgb`, `#rrggbb`);
 * - the colours the baked models are remapped, recoloured or tinted to (`models.manifest.json`);
 * - every hex literal and `0x......` number in src/three (builders should take their colours from
 *   the config; whatever stays there is checked all the same).
 * The colours a remap reads (`from`) are the source kit's own and are not scanned.
 */

const SRC_DIR = join(process.cwd(), "src");
const CONFIG_DIR = join(SRC_DIR, "config");
const THREE_DIR = join(SRC_DIR, "three");
const MANIFEST_FILE = join(CONFIG_DIR, "models.manifest.json");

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
 * Paths are relative to src/config (files of src/three: "three/..."), forward slashes, hex
 * lowercase six digits.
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
  /** The model of a manifest colour. */
  readonly id?: string;
}

/** Source files under `dir` (`.ts`, and `.tsx` when asked); tests are not scanned. */
function listSourceFiles(dir: string, extensions: readonly string[]): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...listSourceFiles(full, extensions));
    } else if (extensions.some((ext) => name.endsWith(ext)) && !/\.test\.tsx?$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

/** `#abc`, `#aabbcc` or `0xaabbcc` as lowercase `#aabbcc`. */
function expandHex(raw: string): string {
  const digits = raw.toLowerCase().replace(/^#|^0x/, "");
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

const HEX_LITERAL = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
const HEX_NUMBER = /\b0x[0-9a-fA-F]{6}\b/g;

function scanFiles(root: string, extensions: readonly string[], prefix: string, numbers: boolean) {
  const hits: HexHit[] = [];
  for (const file of listSourceFiles(root, extensions)) {
    const rel = prefix + relative(root, file).split("\\").join("/");
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((text, index) => {
      const found = [...text.matchAll(HEX_LITERAL)];
      if (numbers) found.push(...text.matchAll(HEX_NUMBER));
      for (const match of found) {
        hits.push({ file: rel, line: index + 1, hex: expandHex(match[0]) });
      }
    });
  }
  return hits;
}

/** The colours of the config files (hex literals). */
function configHits(): HexHit[] {
  return scanFiles(CONFIG_DIR, [".ts"], "", false);
}

/** The colours the builders and the scene code write themselves (hex literals and 0x numbers). */
function threeHits(): HexHit[] {
  return scanFiles(THREE_DIR, [".ts", ".tsx"], "three/", true);
}

/** The colours the models are remapped, recoloured or tinted to in the manifest (not the ones a remap reads). */
function manifestHits(): HexHit[] {
  const hits: HexHit[] = [];
  const manifest = JSON.parse(readFileSync(MANIFEST_FILE, "utf8")) as { models: unknown[] };
  const add = (id: string, value: unknown) => {
    if (typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value)) {
      hits.push({ file: "models.manifest.json", line: 0, hex: `${expandHex(value)}`, id });
    }
  };
  for (const model of manifest.models) {
    if (typeof model !== "object" || model === null) continue;
    const entry = model as { id?: string; tint?: unknown; remap?: unknown; recolor?: unknown };
    const id = entry.id ?? "?";
    add(id, entry.tint);
    if (Array.isArray(entry.remap)) {
      for (const row of entry.remap as { to?: unknown }[]) add(id, row.to);
    }
    if (typeof entry.recolor === "object" && entry.recolor !== null) {
      for (const value of Object.values(entry.recolor)) add(id, value);
    }
  }
  return hits;
}

function collectHits(): HexHit[] {
  return [...configHits(), ...threeHits(), ...manifestHits()];
}

describe("palette guard: no pink, purple or pastel peach in the config, the builders and the model manifest", () => {
  it("finds colours to scan in each place", () => {
    expect(configHits().length).toBeGreaterThan(100);
    expect(threeHits().length).toBeGreaterThan(5);
    expect(manifestHits().length).toBeGreaterThan(50);
  });

  it("reads hex numbers (0x......) and the short form", () => {
    expect(expandHex("0xFF00AA")).toBe("#ff00aa");
    expect(expandHex("#f0a")).toBe("#ff00aa");
    expect(isForbidden("#ff00aa")).toBe(true);
    expect(isForbidden("#3a4047")).toBe(false);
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
