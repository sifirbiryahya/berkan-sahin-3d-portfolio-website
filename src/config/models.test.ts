import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { readAtlasGlb } from "../../scripts/lib/atlasBake.mjs";
import { readBakedGlb, triangleCount } from "../../scripts/lib/modelBake.mjs";

import { atlasFiles } from "./modelAtlas";
import { MODEL_MANIFEST, SQUARE_MODEL_IDS, modelEntry, modelUrl } from "./models";

const ROOT = process.cwd();
const KB = 1024;
/** The plan's target for all baked models together (docs/plans/stage-15-visual-quality.md). */
const TOTAL_BYTES_TARGET = 1.5 * KB * KB;
/** The files one room loads for its furniture: its models and its three atlas pictures (stage 15G). */
const ROOM_GROUP_BYTES_TARGET = 2 * KB * KB;

const VERTEX_COLOR_MODELS = MODEL_MANIFEST.filter((entry) => !entry.atlas);
const ATLAS_MODELS = MODEL_MANIFEST.filter((entry) => entry.atlas);

describe("MODEL_MANIFEST", () => {
  it("has unique ids and a model for every id the square asks for", () => {
    const ids = MODEL_MANIFEST.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of SQUARE_MODEL_IDS) expect(modelEntry(id), id).toBeDefined();
  });

  it("points every model at a baked file within its triangle cap", () => {
    for (const entry of VERTEX_COLOR_MODELS) {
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

  it("points every atlas model at its baked files (and a low variant) within the caps", () => {
    expect(ATLAS_MODELS.length).toBeGreaterThan(0);
    for (const entry of ATLAS_MODELS) {
      const full = path.join(ROOT, "public", modelUrl(entry));
      expect(existsSync(full), `${full} (run npm run models:bake)`).toBe(true);
      const part = readAtlasGlb(readFileSync(full));
      expect(part.indices.length / 3, entry.id).toBeLessThanOrEqual(entry.maxTriangles);
      expect(part.uvs.length / 2, entry.id).toBe(part.positions.length / 3);
      expect(
        part.uvs.every((value) => value >= 0 && value <= 1),
        entry.id,
      ).toBe(true);
      if (entry.lowTriangles !== undefined) {
        const low = path.join(ROOT, "public", modelUrl(entry, "low"));
        expect(low, entry.id).not.toBe(full);
        const lowPart = readAtlasGlb(readFileSync(low));
        expect(lowPart.indices.length / 3, entry.id).toBeLessThanOrEqual(entry.lowTriangles);
      }
    }
  });

  it("has the atlas pictures of every group an atlas model uses", () => {
    for (const group of new Set(ATLAS_MODELS.map((entry) => entry.atlas?.group ?? ""))) {
      for (const { file } of atlasFiles(group)) {
        expect(
          existsSync(path.join(ROOT, "public", "models", "atlas", file)),
          `${file} (run npm run models:bake)`,
        ).toBe(true);
      }
    }
  });

  it("keeps the source file, the licence and a row in LICENSES.md for every model", () => {
    const licenses = readFileSync(path.join(ROOT, "public", "models", "LICENSES.md"), "utf8");
    for (const entry of MODEL_MANIFEST) {
      expect(
        existsSync(path.join(ROOT, "assets", "models", entry.pack, entry.source)),
        entry.id,
      ).toBe(true);
      // Kenney's kits keep one License.txt per pack, Poly Haven's one per model folder.
      const folder = entry.atlas ? path.dirname(entry.source) : ".";
      expect(
        existsSync(path.join(ROOT, "assets", "models", entry.pack, folder, "License.txt")),
        entry.id,
      ).toBe(true);
      const row = licenses
        .split("\n")
        .find((line) => line.includes(`${entry.pack}/${entry.id}.glb`));
      expect(row, entry.id).toBeDefined();
      expect(row).toContain("CC0 1.0");
      expect(row).toContain(entry.atlas ? "polyhaven.com/a/" : "kenney.nl/assets/");
    }
  });

  it("serves no more than the size target in total (the textured models load with their room)", () => {
    const total = VERTEX_COLOR_MODELS.reduce(
      (sum, entry) => sum + statSync(path.join(ROOT, "public", modelUrl(entry))).size,
      0,
    );
    expect(total).toBeLessThanOrEqual(TOTAL_BYTES_TARGET);
  });

  it("keeps the files of one room's furniture (models and atlas pictures) within the room target", () => {
    const groups = new Set(ATLAS_MODELS.map((entry) => entry.atlas?.group ?? ""));
    expect(groups.size).toBeGreaterThan(1);
    for (const group of groups) {
      const models = ATLAS_MODELS.filter((entry) => entry.atlas?.group === group).reduce(
        (sum, entry) => sum + statSync(path.join(ROOT, "public", modelUrl(entry))).size,
        0,
      );
      const pictures = atlasFiles(group)
        .filter(({ file }) => !file.includes(".low."))
        .reduce(
          (sum, { file }) =>
            sum + statSync(path.join(ROOT, "public", "models", "atlas", file)).size,
          0,
        );
      expect(models + pictures, group).toBeLessThanOrEqual(ROOM_GROUP_BYTES_TARGET);
    }
  });

  it("names the low variant of an atlas model only on the low tier, and only when it has one", () => {
    const sofa = modelEntry("sofa-02");
    expect(sofa?.lowTriangles).toBeDefined();
    expect(modelUrl(sofa ?? { pack: "x", id: "y", lowTriangles: 1 }, "low")).toBe(
      "/models/polyhaven/sofa-02.low.glb",
    );
    expect(modelUrl(sofa ?? { pack: "x", id: "y", lowTriangles: 1 }, "medium")).toBe(
      "/models/polyhaven/sofa-02.glb",
    );
    expect(modelUrl({ pack: "p", id: "m" }, "low")).toBe("/models/p/m.glb");
  });
});
