import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { readBakedGlb, triangleCount } from "../../scripts/lib/modelBake.mjs";

import { MODEL_MANIFEST, SQUARE_MODEL_IDS, modelEntry, modelUrl } from "./models";

const ROOT = process.cwd();
const KB = 1024;
/** The plan's target for all baked models together (docs/plans/stage-15-visual-quality.md). */
const TOTAL_BYTES_TARGET = 1.5 * KB * KB;

describe("MODEL_MANIFEST", () => {
  it("has unique ids and a model for every id the square asks for", () => {
    const ids = MODEL_MANIFEST.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of SQUARE_MODEL_IDS) expect(modelEntry(id), id).toBeDefined();
  });

  it("points every model at a baked file within its triangle cap", () => {
    for (const entry of MODEL_MANIFEST) {
      const file = path.join(ROOT, "public", modelUrl(entry));
      expect(existsSync(file), `${file} (run npm run models:bake)`).toBe(true);
      const parts = readBakedGlb(readFileSync(file));
      expect(triangleCount(parts), entry.id).toBeLessThanOrEqual(entry.maxTriangles);
      expect(parts[0]?.name, entry.id).toBe("body");
      for (const spec of entry.parts) {
        expect(
          parts.some((part) => part.name === spec.name),
          `${entry.id}: ${spec.name}`,
        ).toBe(true);
      }
    }
  });

  it("keeps the source file, the pack's licence and a row in LICENSES.md for every model", () => {
    const licenses = readFileSync(path.join(ROOT, "public", "models", "LICENSES.md"), "utf8");
    for (const entry of MODEL_MANIFEST) {
      expect(
        existsSync(path.join(ROOT, "assets", "models", entry.pack, entry.source)),
        entry.id,
      ).toBe(true);
      expect(
        existsSync(path.join(ROOT, "assets", "models", entry.pack, "License.txt")),
        entry.pack,
      ).toBe(true);
      const row = licenses
        .split("\n")
        .find((line) => line.includes(`${entry.pack}/${entry.id}.glb`));
      expect(row, entry.id).toBeDefined();
      expect(row).toContain("CC0 1.0");
      expect(row).toContain("kenney.nl/assets/");
    }
  });

  it("serves no more than the size target in total", () => {
    const total = MODEL_MANIFEST.reduce(
      (sum, entry) => sum + statSync(path.join(ROOT, "public", modelUrl(entry))).size,
      0,
    );
    expect(total).toBeLessThanOrEqual(TOTAL_BYTES_TARGET);
  });
});
