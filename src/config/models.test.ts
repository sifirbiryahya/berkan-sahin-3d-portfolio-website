import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { readAtlasGlb } from "../../scripts/lib/atlasBake.mjs";
import { readBakedGlb, readGlb, triangleCount } from "../../scripts/lib/modelBake.mjs";
import { MODEL_CREDITS } from "../content/modelCredits";

import { atlasFiles } from "./modelAtlas";
import {
  MODEL_BYTES_TARGET,
  MODEL_MANIFEST,
  MODEL_PACKS,
  DISTRICT_MODELS,
  FAIR_ATLAS_GROUP,
  FAIR_MODEL_IDS,
  SQUARE_MODEL_IDS,
  WORLD_MODEL_IDS,
  modelEntry,
  modelUrl,
  type ModelEntry,
} from "./models";

const ROOT = process.cwd();
const KB = 1024;
const BYTE = 5120;
const UNSIGNED_BYTE = 5121;
/** The files one room loads for its furniture: its models and its three atlas pictures (stage 15G). */
const ROOM_GROUP_BYTES_TARGET = 2 * KB * KB;

const VERTEX_COLOR_MODELS = MODEL_MANIFEST.filter((entry) => !entry.atlas);

/** Bytes of a baked file. */
const sizeOf = (url: string) => statSync(path.join(ROOT, "public", url)).size;
/** Are the pack's sources kept outside git (docs/adr/0023)? */
const localSources = (entry: ModelEntry) => MODEL_PACKS[entry.pack]?.localSources === true;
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
      if (entry.lowTriangles !== undefined) {
        const low = readBakedGlb(readFileSync(path.join(ROOT, "public", modelUrl(entry, "low"))));
        expect(triangleCount(low), `${entry.id} (low)`).toBeLessThanOrEqual(entry.lowTriangles);
        expect(low[0]?.name, entry.id).toBe("body");
      }
    }
  });

  it("writes quantized normals and colours as normalised bytes when the manifest asks", () => {
    const quantized = VERTEX_COLOR_MODELS.filter((entry) => entry.quantize);
    expect(quantized.length).toBeGreaterThan(0);
    for (const entry of quantized) {
      const { json } = readGlb(readFileSync(path.join(ROOT, "public", modelUrl(entry))));
      const accessors = json.accessors as { componentType: number; normalized?: boolean }[];
      const meshes = json.meshes as { primitives: { attributes: Record<string, number> }[] }[];
      expect(json.extensionsRequired, entry.id).toEqual(["KHR_mesh_quantization"]);
      for (const mesh of meshes) {
        const { NORMAL = -1, COLOR_0 = -1 } = mesh.primitives[0]?.attributes ?? {};
        expect(accessors[NORMAL], entry.id).toMatchObject({
          componentType: BYTE,
          normalized: true,
        });
        expect(accessors[COLOR_0], entry.id).toMatchObject({
          componentType: UNSIGNED_BYTE,
          normalized: true,
        });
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
      const row = licenses
        .split("\n")
        .find((line) => line.includes(`${entry.pack}/${entry.id}.glb`));
      expect(row, entry.id).toBeDefined();
      if (localSources(entry)) {
        // Sources outside git (docs/adr/0023): the baked files and the row are what must be here.
        expect(existsSync(path.join(ROOT, "public", modelUrl(entry))), entry.id).toBe(true);
        if (entry.lowTriangles !== undefined) {
          expect(row, entry.id).toContain(`${entry.pack}/${entry.id}.low.glb`);
        }
      } else {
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
      }
      if (entry.licence === "cc-by-4.0") {
        // Attribution: licence, author, the model's Sketchfab page and the note that it was changed.
        const credit = MODEL_CREDITS.find((item) => item.ids.includes(entry.id));
        expect(credit, entry.id).toBeDefined();
        expect(row).toContain("CC BY 4.0");
        expect(row).toContain("https://creativecommons.org/licenses/by/4.0/");
        expect(row).toContain(credit?.author ?? "?");
        expect(row).toContain("https://sketchfab.com/3d-models/");
        expect(row).toContain("değiştirildi");
      } else {
        expect(row).toContain("CC0 1.0");
        expect(row).toContain(entry.atlas ? "polyhaven.com/a/" : "kenney.nl/assets/");
      }
    }
  });

  it("serves no more than the size target per pack (the textured models load with their room)", () => {
    const shared = VERTEX_COLOR_MODELS.filter((entry) => !MODEL_BYTES_TARGET.packs[entry.pack]);
    const total = shared.reduce((sum, entry) => sum + sizeOf(modelUrl(entry)), 0);
    expect(total).toBeLessThanOrEqual(MODEL_BYTES_TARGET.shared);
    for (const [pack, target] of Object.entries(MODEL_BYTES_TARGET.packs)) {
      const entries = MODEL_MANIFEST.filter((entry) => entry.pack === pack);
      expect(entries.length, pack).toBeGreaterThan(0);
      const full = entries.reduce((sum, entry) => sum + sizeOf(modelUrl(entry)), 0);
      const low = entries.reduce((sum, entry) => sum + sizeOf(modelUrl(entry, "low")), 0);
      expect(full, pack).toBeLessThanOrEqual(target.full);
      expect(low, `${pack} (low)`).toBeLessThanOrEqual(target.low);
    }
  });

  it("keeps the files of one room's furniture (models and atlas pictures) within the room target", () => {
    // A pack with a target of its own (the fun fair) is not one room's furniture.
    const groups = new Set(
      ATLAS_MODELS.filter((entry) => !MODEL_BYTES_TARGET.packs[entry.pack]).map(
        (entry) => entry.atlas?.group ?? "",
      ),
    );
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

  it("names the low variant of a model only on the low tier, and only when it has one", () => {
    const sofa = modelEntry("sofa-02");
    expect(sofa?.lowTriangles).toBeDefined();
    expect(modelUrl(sofa ?? { pack: "x", id: "y", lowTriangles: 1 }, "low")).toBe(
      "/models/polyhaven/sofa-02.low.glb",
    );
    expect(modelUrl(sofa ?? { pack: "x", id: "y", lowTriangles: 1 }, "medium")).toBe(
      "/models/polyhaven/sofa-02.glb",
    );
    expect(modelUrl({ pack: "p", id: "m" }, "low")).toBe("/models/p/m.glb");
    // A simplified vertex-colour model has a low variant too (docs/adr/0023).
    const bench = modelEntry("gym-weight-bench");
    expect(bench?.atlas).toBeUndefined();
    expect(modelUrl(bench ?? { pack: "x", id: "y" }, "low")).toBe(
      "/models/sketchfab-gym/gym-weight-bench.low.glb",
    );
  });
});

describe("the fun fair's pack (stage 18, docs/adr/0024)", () => {
  const rows = MODEL_MANIFEST.filter((entry) => entry.pack === "sketchfab-lunapark");

  it("is named model by model, each with a light version", () => {
    expect([...FAIR_MODEL_IDS].sort()).toEqual(rows.map((row) => row.id).sort());
    for (const row of rows) expect(row.lowTriangles, row.id).toBeDefined();
  });

  it("draws every pictured model with the one colour-only atlas", () => {
    const groups = new Set(rows.flatMap((row) => (row.atlas ? [row.atlas.group] : [])));
    expect([...groups]).toEqual([FAIR_ATLAS_GROUP]);
    expect(atlasFiles(FAIR_ATLAS_GROUP).map(({ map }) => map)).toEqual(["color", "color"]);
  });
});

describe("the models loaded before the square is shown (stage 17A)", () => {
  // The square's bench is from the Coaster Kit too, so the coaster is named by its track pieces.
  it("are the square's and the motor boat: no gym, coaster track or textured model", () => {
    expect(WORLD_MODEL_IDS).toEqual([...SQUARE_MODEL_IDS, DISTRICT_MODELS.pier.boat]);
    const track: readonly string[] = Object.values(DISTRICT_MODELS.lunaparkCoaster);
    const late = WORLD_MODEL_IDS.filter((id) => {
      const entry = modelEntry(id);
      return !entry || entry.atlas || entry.pack === "sketchfab-gym" || track.includes(id);
    });
    expect(late).toEqual([]);
  });
});
