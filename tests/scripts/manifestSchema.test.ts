import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  MODEL_ID_PATTERN as APP_ID,
  MODEL_PACK_PATTERN as APP_PACK,
  MODEL_SOURCE_PATTERN as APP_SOURCE,
} from "../../src/config/models";
import {
  MODEL_ID_PATTERN,
  MODEL_PACK_PATTERN,
  MODEL_SOURCE_PATTERN,
  parseModelsManifest,
} from "../../scripts/lib/manifestSchema.mjs";

const manifestFile = path.join(process.cwd(), "src", "config", "models.manifest.json");
const real: unknown = JSON.parse(readFileSync(manifestFile, "utf8"));

const DEFAULTS = {
  scale: 1,
  yawDeg: 0,
  centerXZ: true,
  groundY: true,
  offset: [0, 0, 0],
  gain: 1,
};
const ROW = {
  id: "bench",
  pack: "kenney",
  source: "kit/bench.glb",
  maxTriangles: 100,
  licence: "cc0",
};

function manifestWith(row: Record<string, unknown>) {
  return { defaults: DEFAULTS, models: [{ ...ROW, ...row }] };
}

describe("the bake script's manifest schema", () => {
  it("keeps the path patterns of the app (the script cannot import the TypeScript config)", () => {
    expect(MODEL_ID_PATTERN.source).toBe(APP_ID.source);
    expect(MODEL_PACK_PATTERN.source).toBe(APP_PACK.source);
    expect(MODEL_SOURCE_PATTERN.source).toBe(APP_SOURCE.source);
  });

  it("accepts the real manifest, defaults filled in", () => {
    const parsed = parseModelsManifest(real);
    expect(parsed.models.length).toBeGreaterThan(50);
    for (const entry of parsed.models) {
      expect(entry.scale).toBeGreaterThan(0);
      expect(entry.offset).toHaveLength(3);
    }
  });

  it("refuses a source that leaves the pack's folder, an absolute path or a bad pack or id", () => {
    for (const source of [
      "../secret.glb",
      "/etc/passwd.glb",
      "kit/../../x.glb",
      "C:/x.glb",
      "a\b.glb",
    ]) {
      expect(() => parseModelsManifest(manifestWith({ source })), source).toThrow(/bench/);
    }
    expect(() => parseModelsManifest(manifestWith({ pack: "../kenney" }))).toThrow();
    expect(() => parseModelsManifest(manifestWith({ id: "Bench/../x" }))).toThrow();
  });

  it("refuses a duplicate id and a number that cannot be right", () => {
    const twice = { defaults: DEFAULTS, models: [ROW, ROW] };
    expect(() => parseModelsManifest(twice)).toThrow(/duplicate/);
    expect(() => parseModelsManifest(manifestWith({ scale: 0 }))).toThrow();
    expect(() => parseModelsManifest(manifestWith({ maxTriangles: -3 }))).toThrow();
  });
});
