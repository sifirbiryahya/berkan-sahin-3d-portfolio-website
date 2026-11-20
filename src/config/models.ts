import { z } from "@/lib/zod";

import manifestJson from "./models.manifest.json";

/**
 * The manifest of the baked CC0 models (docs/adr/0021). `models.manifest.json` is the single source
 * of data: `scripts/bake-models.mjs` reads the JSON to make `public/models/<pack>/<id>.glb`, and the
 * scene reads it through the schema below to know which files exist and how to use them.
 */

/** The shared material a model's geometry is merged into (a key of `MaterialSet`). */
export const MODEL_MATERIALS = [
  "flat",
  "timber",
  "stone",
  "foliage",
  "canopy",
  "leaf",
  "petal",
  "plaster",
  "roof",
  "planks",
] as const;
export type ModelMaterial = (typeof MODEL_MATERIALS)[number];

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const hexColor = z.string().regex(HEX_COLOR);
const vector3 = z.tuple([z.number(), z.number(), z.number()]);

const partSchema = z
  .object({
    name: z.string().min(1),
    nodes: z.array(z.string().min(1)).optional(),
    materials: z.array(z.string().min(1)).optional(),
  })
  .refine((part) => (part.nodes?.length ?? 0) + (part.materials?.length ?? 0) > 0, {
    message: "a part needs source nodes or materials",
  });

const remapSchema = z.object({
  from: hexColor,
  to: hexColor,
  tolerance: z.number().positive(),
});

const entrySchema = z.object({
  /** Name used in the code; also the baked file name. */
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  pack: z.string().regex(/^[a-z0-9-]+$/),
  /** The source file inside `assets/models/<pack>/`. */
  source: z.string().regex(/^[A-Za-z0-9_.-]+\.glb$/),
  scale: z.number().positive(),
  yawDeg: z.number(),
  centerXZ: z.boolean(),
  groundY: z.boolean(),
  offset: vector3,
  gain: z.number().positive(),
  tint: hexColor.optional(),
  /** Palette colours swapped for others (colormap kits have one material, so `recolor` cannot reach them). */
  remap: z.array(remapSchema).default([]),
  recolor: z.record(z.string(), hexColor).default({}),
  parts: z.array(partSchema).default([]),
  material: z.enum(MODEL_MATERIALS),
  maxTriangles: z.number().int().positive(),
  licence: z.string().min(1),
});

const manifestSchema = z.object({
  defaults: entrySchema
    .pick({ scale: true, yawDeg: true, centerXZ: true, groundY: true, offset: true, gain: true })
    .strict(),
  licences: z.record(z.string(), z.object({ name: z.string(), url: z.string().url() })),
  packs: z.record(z.string(), z.object({ title: z.string(), url: z.string().url() })),
  models: z.array(z.unknown()),
});

export type ModelEntry = z.infer<typeof entrySchema>;

/** The rows of the manifest with the file's defaults filled in, validated. */
function parseManifest(): readonly ModelEntry[] {
  const manifest = manifestSchema.parse(manifestJson);
  const entries = manifest.models.map((raw) =>
    entrySchema.parse({ ...manifest.defaults, ...(raw as object) }),
  );
  const ids = new Set<string>();
  for (const entry of entries) {
    if (ids.has(entry.id)) throw new Error(`Duplicate model id "${entry.id}"`);
    ids.add(entry.id);
    if (!(entry.pack in manifest.packs)) throw new Error(`Model "${entry.id}": unknown pack`);
    if (!(entry.licence in manifest.licences)) {
      throw new Error(`Model "${entry.id}": unknown licence "${entry.licence}"`);
    }
  }
  return entries;
}

export const MODEL_MANIFEST: readonly ModelEntry[] = parseManifest();

/** Public URL of the baked file of a model. */
export function modelUrl(entry: Pick<ModelEntry, "pack" | "id">): string {
  return `/models/${entry.pack}/${entry.id}.glb`;
}

/** The manifest row of a model, or undefined for an unknown id. */
export function modelEntry(id: string): ModelEntry | undefined {
  return MODEL_MANIFEST.find((entry) => entry.id === id);
}

/** Name of the part that holds everything not listed as a separate part (same as the bake script). */
export const MODEL_BODY_PART = "body";

/** The baked models the town square draws, by the object they stand in for (ids of the manifest). */
export const SQUARE_MODELS = {
  bench: "bench",
  fence: "fence",
  fountainBasin: "fountain-basin",
  bush: "bush",
  flowerBush: "bush-flowering",
  /** The near trees by `TreeKind`, then the cheaper ones of the far forests. */
  tree: { round: "tree-round", cypress: "tree-cypress", pine: "tree-pine" },
  farTree: { round: "tree-far-round", pine: "tree-far-pine" },
  /** The three sailboats of the bay, by `BoatSpot.palette`. */
  boats: ["boat-sail-a", "boat-sail-b", "ship-small"],
  /** The two market stalls (spot 0 and 1) and the goods laid out on their counters. */
  stalls: ["stall-red", "stall-green"],
  goods: { apple: "food-apple", orange: "food-orange", pumpkin: "food-pumpkin", loaf: "food-loaf" },
  /** The castle's pieces: a tower is a base, a mid piece and a roof stacked; walls are one tile each. */
  castle: {
    towerBase: "castle-tower-base",
    towerMid: "castle-tower-mid",
    towerRoof: "castle-tower-roof",
    wall: "castle-wall",
  },
} as const;

/** Models of the objects the rooms and the districts draw (stage 15E and 15G use them). */
export const CLUTTER_MODELS = { bench: "bench", barrel: "barrel", crate: "crate" } as const;

/**
 * The models the town square is built from: they load together with the textures (before the
 * world is built). The districts' models load with their own build (stage 15E).
 */
export const SQUARE_MODEL_IDS: readonly string[] = [
  SQUARE_MODELS.bench,
  SQUARE_MODELS.fence,
  SQUARE_MODELS.fountainBasin,
  SQUARE_MODELS.bush,
  SQUARE_MODELS.flowerBush,
  ...Object.values(SQUARE_MODELS.tree),
  ...Object.values(SQUARE_MODELS.farTree),
  ...SQUARE_MODELS.boats,
  ...SQUARE_MODELS.stalls,
  ...Object.values(SQUARE_MODELS.goods),
  ...Object.values(SQUARE_MODELS.castle),
];
