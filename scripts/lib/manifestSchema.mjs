/**
 * The shape of `src/config/models.manifest.json` as the bake script needs it. The script puts
 * `pack`, `source` and `id` into file paths, so it checks them (and every number it computes with)
 * before it reads or writes anything. The three path patterns are the app's own
 * (`src/config/models.ts`: MODEL_ID_PATTERN, MODEL_PACK_PATTERN, MODEL_SOURCE_PATTERN); a test
 * (`tests/scripts/manifestSchema.test.ts`) keeps the two copies equal, because this plain Node
 * script cannot import the TypeScript config.
 */
import { z } from "zod";

export const MODEL_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const MODEL_PACK_PATTERN = /^[a-z0-9-]+$/;
export const MODEL_SOURCE_PATTERN =
  /^[A-Za-z0-9_-][A-Za-z0-9_.-]*(\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*\.(glb|gltf)$/;

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const vector3 = z.tuple([z.number(), z.number(), z.number()]);
const box = z.object({ min: vector3, max: vector3 });

const part = z.object({
  name: z.string().min(1),
  nodes: z.array(z.string().min(1)).optional(),
  materials: z.array(z.string().min(1)).optional(),
  colors: z.array(hexColor).optional(),
  colorTolerance: z.number().positive().optional(),
  box: box.optional(),
  pieces: z.array(vector3).optional(),
});

const share = z.number().min(0).max(1);
const cover = z
  .object({
    material: z.string().min(1),
    rect: z.tuple([share, share, share, share]),
    color: hexColor.optional(),
    from: z.tuple([share, share]).optional(),
  })
  .refine(({ rect }) => rect[0] < rect[2] && rect[1] < rect[3], "a cover has no size")
  .refine(({ color, from }) => (color === undefined) !== (from === undefined), {
    message: "a cover needs a color or a place to copy from, not both",
  });

const entry = z.object({
  id: z.string().regex(MODEL_ID_PATTERN),
  pack: z.string().regex(MODEL_PACK_PATTERN),
  source: z.string().regex(MODEL_SOURCE_PATTERN),
  scale: z.number().positive(),
  yawDeg: z.number(),
  centerXZ: z.boolean(),
  groundY: z.boolean(),
  offset: vector3,
  gain: z.number().positive(),
  tint: hexColor.optional(),
  remap: z
    .array(
      z.object({
        from: hexColor,
        to: hexColor,
        tolerance: z.number().positive(),
        mode: z.enum(["multiply", "shade"]).optional(),
        // Only the picture of this material is recoloured (atlas rows of a GLB; default: every one).
        material: z.string().optional(),
      }),
    )
    .default([]),
  recolor: z.record(z.string(), hexColor).default({}),
  parts: z.array(part).default([]),
  material: z.string().optional(),
  maxTriangles: z.number().int().positive(),
  lowTriangles: z.number().int().positive().optional(),
  drop: z
    .object({
      materials: z.array(z.string().min(1)).optional(),
      nodes: z.array(z.string().min(1)).optional(),
      boxes: z.array(box).optional(),
      pieces: z.array(vector3).optional(),
    })
    .optional(),
  // Small parts only the low version leaves out, so its few triangles go to the shape itself.
  lowDrop: z
    .object({
      materials: z.array(z.string().min(1)).optional(),
      nodes: z.array(z.string().min(1)).optional(),
    })
    .optional(),
  // Thin parts the low version makes thicker (by `byM` metres round each), so they stay visible.
  lowThicken: z
    .object({ materials: z.array(z.string().min(1)).min(1), byM: z.number().positive() })
    .optional(),
  keepNodes: z.array(z.string().min(1)).optional(),
  autoGlass: z.boolean().default(false),
  quantize: z.boolean().default(false),
  atlas: z
    .object({
      group: z.string().regex(MODEL_PACK_PATTERN),
      tile: z.number().int().positive().optional(),
      tiles: z.record(z.string().min(1), z.number().int().positive()).optional(),
      covers: z.array(cover).optional(),
    })
    .optional(),
  licence: z.string().min(1),
});

const defaults = z.object({
  scale: z.number().positive(),
  yawDeg: z.number(),
  centerXZ: z.boolean(),
  groundY: z.boolean(),
  offset: vector3,
  gain: z.number().positive(),
});

const manifest = z.object({
  defaults,
  models: z.array(z.record(z.string(), z.unknown())),
});

/**
 * The manifest's rows with the file's defaults filled in, every one validated (a path-forming
 * field that does not match its pattern, a duplicate id or a missing number is an error that names
 * the row). The rest of the file (licences, packs) belongs to the app.
 * @param {unknown} json the parsed manifest file
 * @returns {{ defaults: object, models: object[] }}
 */
export function parseModelsManifest(json) {
  const parsed = manifest.parse(json);
  const seen = new Set();
  const models = parsed.models.map((raw, index) => {
    const result = entry.safeParse({ ...parsed.defaults, ...raw });
    if (!result.success) {
      const name = typeof raw.id === "string" ? raw.id : `row ${index}`;
      throw new Error(
        `models.manifest.json, ${name}: ${result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")}`,
      );
    }
    if (seen.has(result.data.id))
      throw new Error(`models.manifest.json: duplicate id "${result.data.id}"`);
    seen.add(result.data.id);
    return result.data;
  });
  return { defaults: parsed.defaults, models };
}
