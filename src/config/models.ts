import { z } from "@/lib/zod";

import { GYM_MODEL_IDS } from "./gym/machines";
import { atlasGroup } from "./modelAtlas";
import manifestJson from "./models.manifest.json";
import type { QualityTier } from "./quality";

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

/**
 * The patterns of the fields the bake script puts into file paths. `scripts/lib/manifestSchema.mjs`
 * keeps a copy (a plain Node script cannot import this file); `tests/scripts/manifestSchema.test.ts`
 * checks that the two are equal.
 */
export const MODEL_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const MODEL_PACK_PATTERN = /^[a-z0-9-]+$/;
export const MODEL_SOURCE_PATTERN =
  /^[A-Za-z0-9_-][A-Za-z0-9_.-]*(\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*\.(glb|gltf)$/;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const hexColor = z.string().regex(HEX_COLOR);
const vector3 = z.tuple([z.number(), z.number(), z.number()]);
/** A box in the coordinates of the baked file (after scale, yaw, centring, grounding and offset). */
const boxSchema = z
  .object({ min: vector3, max: vector3 })
  .refine((box) => box.min.every((value, axis) => value < (box.max[axis] ?? value)), {
    message: "a box needs min below max on every axis",
  });

const partSchema = z
  .object({
    name: z.string().min(1),
    nodes: z.array(z.string().min(1)).optional(),
    materials: z.array(z.string().min(1)).optional(),
    /** Palette colours (colormap kits): a triangle whose palette texel is one of them belongs to the part. */
    colors: z.array(hexColor).optional(),
    colorTolerance: z.number().positive().optional(),
    /** A triangle whose centroid lies inside the box belongs to the part (after the node and material rules). */
    box: boxSchema.optional(),
    /**
     * Whole connected pieces of the model (a machine's moving lever with its roller and bolts), each
     * named by the middle of its bounds in the baked file's coordinates; wins over the other rules.
     */
    pieces: z.array(vector3).optional(),
  })
  .refine(
    (part) =>
      (part.nodes?.length ?? 0) +
        (part.materials?.length ?? 0) +
        (part.colors?.length ?? 0) +
        (part.pieces?.length ?? 0) +
        (part.box ? 1 : 0) >
      0,
    { message: "a part needs source nodes, materials, palette colours, pieces or a box" },
  );

const remapSchema = z.object({
  from: hexColor,
  to: hexColor,
  tolerance: z.number().positive(),
  /**
   * "multiply" (default): the texel times to / from per channel. "shade": `to` times the texel's
   * luminance over `from`'s (for a saturated `from` with a channel near zero).
   */
  mode: z.enum(["multiply", "shade"]).optional(),
});

const share = z.number().min(0).max(1);
/**
 * A rectangle of a source picture painted over before it is packed (a brand, an English word):
 * [left, top, right, bottom] in shares of the picture, filled with `color` or with the same size of
 * the picture starting at `from`, so a pattern goes on.
 */
const coverSchema = z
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

const baseEntrySchema = z.object({
  /** Name used in the code; also the baked file name. */
  id: z.string().regex(MODEL_ID_PATTERN),
  pack: z.string().regex(MODEL_PACK_PATTERN),
  /**
   * The source file inside `assets/models/<pack>/`: a GLB, or (atlas models from Poly Haven) a glTF in
   * the folder of its asset, e.g. `sofa_02/sofa_02_1k.gltf`.
   */
  source: z.string().regex(MODEL_SOURCE_PATTERN),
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
  /** The shared vertex-colour material the geometry merges into; atlas models have none (they use the atlas material). */
  material: z.enum(MODEL_MATERIALS).optional(),
  maxTriangles: z.number().int().positive(),
  /** Triangle cap of the `low` tier's variant (`<id>.low.glb`), simplified from the source. */
  lowTriangles: z.number().int().positive().optional(),
  /** Source triangles thrown away (a scene floor, a stray plane): by material, node or box. */
  drop: z
    .object({
      materials: z.array(z.string().min(1)).optional(),
      nodes: z.array(z.string().min(1)).optional(),
      boxes: z.array(boxSchema).optional(),
      pieces: z.array(vector3).optional(),
    })
    .optional(),
  /**
   * Small parts (rows of bulbs, joint balls, raised letters) that only the low version leaves out:
   * they would take most of its few triangles and the shape itself would fall apart.
   */
  lowDrop: z
    .object({
      materials: z.array(z.string().min(1)).optional(),
      nodes: z.array(z.string().min(1)).optional(),
    })
    .optional(),
  /**
   * Thin parts (the coaster's posts) that only the low version makes thicker, by `byM` metres
   * round each: under a pixel wide on a phone without antialiasing they look dashed. No triangle
   * is added. Vertex-colour models only.
   */
  lowThicken: z
    .object({ materials: z.array(z.string().min(1)).min(1), byM: z.number().positive() })
    .optional(),
  /** Bake only these source nodes and everything below them (one file holding several models). */
  keepNodes: z.array(z.string().min(1)).min(1).optional(),
  /** Triangles of see-through materials (blended, transmissive) go to the `glass` part. */
  autoGlass: z.boolean().default(false),
  /** Normals and colours as normalised bytes (KHR_mesh_quantization): about half the file size. */
  quantize: z.boolean().default(false),
  /**
   * A textured model whose pictures are packed into the atlas of a group (docs/adr/0022). It keeps
   * its UVs; `tile` is its tile's edge in pixels of the group's reference atlas (a multiple of the
   * group's cell, default one cell). A GLB of several materials (docs/adr/0024) gets one tile per
   * colour picture; `tiles` sets the edge by the name of the material that shows it.
   */
  atlas: z
    .object({
      group: z.string().regex(/^[a-z0-9-]+$/),
      tile: z.number().int().positive().optional(),
      tiles: z.record(z.string().min(1), z.number().int().positive()).optional(),
      covers: z.array(coverSchema).optional(),
    })
    .optional(),
  licence: z.string().min(1),
});

const entrySchema = baseEntrySchema.superRefine((entry, context) => {
  const issue = (message: string) => context.addIssue({ code: "custom", message });
  if (entry.lowTriangles !== undefined && entry.lowTriangles > entry.maxTriangles) {
    issue("lowTriangles is above maxTriangles");
  }
  if (entry.lowDrop && entry.lowTriangles === undefined) issue("lowDrop needs lowTriangles");
  if (entry.lowThicken && (entry.atlas || entry.lowTriangles === undefined)) {
    issue("lowThicken needs lowTriangles and a model without an atlas");
  }
  if (!entry.atlas) {
    if (!entry.material) issue("a model without an atlas needs a material");
    return;
  }
  // A Sketchfab GLB may leave pieces out, repaint a material and be quantized (docs/adr/0024).
  const glb = entry.source.endsWith(".glb");
  const { tiles, covers } = entry.atlas;
  if (!glb && (entry.drop || entry.keepNodes || entry.quantize || tiles || covers)) {
    issue("a glTF atlas model has no drop, keepNodes, quantize, tiles or covers");
  }
  if (!glb && entry.lowDrop) issue("a glTF atlas model has no lowDrop");
  if (entry.autoGlass || entry.drop?.pieces) issue("an atlas model has no autoGlass or pieces");
  if (entry.material) issue("an atlas model has no vertex-colour material");
  if (entry.parts.length > 0 || entry.tint !== undefined) {
    issue("an atlas model keeps its textures: no parts or tint");
  }
  if (!glb && (Object.keys(entry.recolor).length > 0 || entry.remap.length > 0)) {
    issue("a glTF atlas model has no recolor or remap");
  }
  const group = atlasGroup(entry.atlas.group);
  if (!group) {
    issue(`unknown atlas group "${entry.atlas.group}"`);
  } else {
    const edges = [entry.atlas.tile ?? group.tile, ...Object.values(entry.atlas.tiles ?? {})];
    if (edges.some((edge) => edge % group.tile !== 0)) {
      issue("an atlas tile must be a multiple of the group's tile");
    }
  }
});

const manifestSchema = z.object({
  defaults: baseEntrySchema
    .pick({ scale: true, yawDeg: true, centerXZ: true, groundY: true, offset: true, gain: true })
    .strict(),
  licences: z.record(z.string(), z.object({ name: z.string(), url: z.string().url() })),
  packs: z.record(
    z.string(),
    z.object({
      title: z.string(),
      url: z.string().url(),
      /**
       * The pack's sources are not in git (too big; docs/adr/0023): they are downloaded again from
       * the links in public/models/LICENSES.md before a bake.
       */
      localSources: z.boolean().optional(),
    }),
  ),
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

/** The packs of the manifest (title, link, whether the sources live outside git). */
export const MODEL_PACKS = manifestSchema.parse(manifestJson).packs;

/** Does a model have a lighter `low` tier file? Its file then depends on the quality tier. */
export function hasLowVariant(id: string): boolean {
  const entry = modelEntry(id);
  return entry?.atlas !== undefined || entry?.lowTriangles !== undefined;
}

/**
 * Public URL of the baked file of a model. A model that has a `lowTriangles` variant (atlas or
 * vertex colour) gives the lighter file (`<id>.low.glb`) for the `low` tier.
 */
export function modelUrl(
  entry: Pick<ModelEntry, "pack" | "id" | "lowTriangles">,
  tier?: QualityTier,
): string {
  const low = tier === "low" && entry.lowTriangles !== undefined;
  return `/models/${entry.pack}/${entry.id}${low ? ".low" : ""}.glb`;
}

/** The manifest row of a model, or undefined for an unknown id. */
export function modelEntry(id: string): ModelEntry | undefined {
  return MODEL_MANIFEST.find((entry) => entry.id === id);
}

const MEGABYTE = 1024 * 1024;

/**
 * How many bytes the baked models may take on the server, per pack (a test sums the files; the
 * Poly Haven furniture is counted per room instead). The Kenney packs share the stage 15 target (docs/plans/stage-15-visual-quality.md); a pack
 * with a `low` tier variant has one target for its desktop files and one for its `.low.glb` files.
 */
export const MODEL_BYTES_TARGET: {
  readonly shared: number;
  readonly packs: Readonly<Record<string, { readonly full: number; readonly low: number }>>;
} = {
  /** Every pack without a row of its own (the Kenney kits) together. */
  shared: 1.5 * MEGABYTE,
  packs: {
    /** The Sketchfab gym machines (docs/adr/0023): `<id>.glb` and `<id>.low.glb`. */
    "sketchfab-gym": { full: 3 * MEGABYTE, low: 1.2 * MEGABYTE },
    /** The Sketchfab fun fair (docs/adr/0024), without its atlas pictures. */
    "sketchfab-lunapark": { full: 4 * MEGABYTE, low: 1.25 * MEGABYTE },
  },
};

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

/** The square lamp post (Fantasy Town Kit): its lamp is the "glass" part. */
export const LANTERN_MODEL = "lantern";
/** Name of the part of a model that glows (the lamp glass of the lantern), baked by palette colour. */
export const MODEL_GLASS_PART = "glass";

/** Models of the objects the rooms and the districts draw (stage 15E and 15G use them). */
export const CLUTTER_MODELS = { bench: "bench", barrel: "barrel", crate: "crate" } as const;

/**
 * The models the town square is built from: they load together with the textures (before the
 * world is built). The districts' models load once the square is on the screen (stage 17A).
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
  LANTERN_MODEL,
];

/**
 * The models of the districts (stage 15E, docs/adr/0021) by the object they stand in for. They load
 * after the square is on the screen, just before the districts are built (stage 17A).
 */
export const DISTRICT_MODELS = {
  /** Shared by the districts: a bench, a litter bin and the lamp post of the square. */
  bench: "bench",
  bin: "bin",
  lantern: LANTERN_MODEL,
  pier: { boat: "boat-speed", chest: "pier-chest", barrel: "barrel", crate: "crate" },
  /** The gym: the palms, and the Sketchfab machines and the 45 lb plate (stage 16, docs/adr/0023). */
  gym: { palms: ["palm-tall", "palm-bend"], machines: GYM_MODEL_IDS },
  /**
   * The garden's textured Poly Haven models (stage 15E', docs/adr/0022), all in the atlas group
   * `garden`: the fire pit with its benches, two planter boxes and the tool corner's pieces.
   */
  garden: {
    atlasGroup: "garden",
    firePit: "stone-fire-pit",
    bench: "garden-bench",
    planters: ["planter-box-01", "planter-box-02"],
    tools: {
      spade: "garden-spade",
      pickaxe: "garden-pickaxe",
      wateringCan: "garden-watering-can",
      hose: "garden-hose",
      trowel: "garden-trowel",
    },
    bucket: "garden-bucket",
    /** The garden's conifers are the square's trees, so the district list must name them too. */
    conifers: {
      pine: SQUARE_MODELS.tree.pine,
      cypress: SQUARE_MODELS.tree.cypress,
      slender: SQUARE_MODELS.farTree.pine,
    },
  },
  /** The park's textured Poly Haven models, in the atlas group `park`: benches, crates, a drum for a bin, a utility cabinet. */
  park: {
    atlasGroup: "park",
    bench: "park-bench",
    crates: ["park-crate-01", "park-crate-02"],
    drum: "park-drum",
    utilityBox: "park-utility-box",
  },
} as const;

/**
 * The fun fair's Sketchfab models (stage 18, docs/adr/0024), by the object they are. The ones with a
 * picture share the colour-only atlas group `fair`; the others are vertex-coloured.
 */
export const FAIR_ATLAS_GROUP = "fair";
export const FAIR_MODELS = {
  wheel: { frame: "fair-wheel-frame", cabin: "fair-wheel-cabin", stand: "fair-wheel-stand" },
  carousel: {
    garden: "fair-carousel-garden",
    top: "fair-carousel-top",
    /** By slot, in turn: the outer ring's white horse and the inner ring's black one. */
    horses: ["fair-horse-white", "fair-horse-black"],
  },
  ship: "fair-ship",
  coaster: { track: "fair-coaster-track", cart: "fair-coaster-cart" },
  bumperCars: {
    red: "fair-bumper-car",
    navy: "fair-bumper-car-navy",
    amber: "fair-bumper-car-amber",
  },
  tent: "fair-tent",
  funhouse: "fair-funhouse",
  ticketBooth: "fair-ticket-booth",
  stripedBooth: "fair-booth-striped",
  stalls: { red: "fair-stall-red", blue: "fair-stall-blue", yellow: "fair-stall-yellow" },
  carts: { hotdog: "fair-cart-hotdog", coffee: "fair-cart-coffee", popcorn: "fair-cart-popcorn" },
  claw: "fair-claw",
  basketball: "fair-basketball",
  bears: { brown: "fair-bear-brown", white: "fair-bear-white" },
  balloons: "fair-balloon-bunch",
  balloon: "fair-balloon",
} as const;

/** Every model id of the fun fair's pack. */
export const FAIR_MODEL_IDS: readonly string[] = [
  ...Object.values(FAIR_MODELS.wheel),
  FAIR_MODELS.carousel.garden,
  FAIR_MODELS.carousel.top,
  ...FAIR_MODELS.carousel.horses,
  FAIR_MODELS.ship,
  ...Object.values(FAIR_MODELS.coaster),
  ...Object.values(FAIR_MODELS.bumperCars),
  FAIR_MODELS.tent,
  FAIR_MODELS.funhouse,
  FAIR_MODELS.ticketBooth,
  FAIR_MODELS.stripedBooth,
  ...Object.values(FAIR_MODELS.stalls),
  ...Object.values(FAIR_MODELS.carts),
  FAIR_MODELS.claw,
  FAIR_MODELS.basketball,
  ...Object.values(FAIR_MODELS.bears),
  FAIR_MODELS.balloons,
  FAIR_MODELS.balloon,
];

/**
 * When a load counts as stuck: this many checks in a row, this far apart, in which not one byte of
 * its models and not one of their pictures arrived. What is still missing is then drawn procedurally.
 */
export const MODEL_STALL = { checkEveryMs: 5000, checks: 4 } as const;

/** The atlas groups the districts draw with (their pictures stay in memory with the scene, so each one is kept small). */
export const DISTRICT_ATLAS_GROUPS: readonly string[] = [
  DISTRICT_MODELS.garden.atlasGroup,
  DISTRICT_MODELS.park.atlasGroup,
  FAIR_ATLAS_GROUP,
];

/** Every model id of the districts. */
export const DISTRICT_MODEL_IDS: readonly string[] = [
  DISTRICT_MODELS.bench,
  DISTRICT_MODELS.bin,
  DISTRICT_MODELS.lantern,
  // Not the pier's boat: `BoatDriver` draws it, from the square's set.
  DISTRICT_MODELS.pier.chest,
  DISTRICT_MODELS.pier.barrel,
  DISTRICT_MODELS.pier.crate,
  ...DISTRICT_MODELS.gym.palms,
  ...DISTRICT_MODELS.gym.machines,
  DISTRICT_MODELS.garden.firePit,
  DISTRICT_MODELS.garden.bench,
  ...DISTRICT_MODELS.garden.planters,
  ...Object.values(DISTRICT_MODELS.garden.tools),
  DISTRICT_MODELS.garden.bucket,
  ...Object.values(DISTRICT_MODELS.garden.conifers),
  DISTRICT_MODELS.park.bench,
  ...DISTRICT_MODELS.park.crates,
  DISTRICT_MODELS.park.drum,
  DISTRICT_MODELS.park.utilityBox,
  ...FAIR_MODEL_IDS,
];

/**
 * The models loaded before the square is shown: the square's own and the motor boat, which
 * `BoatDriver` builds at mount (without it the boat would be the procedural one for good).
 */
export const WORLD_MODEL_IDS: readonly string[] = [
  ...new Set([...SQUARE_MODEL_IDS, DISTRICT_MODELS.pier.boat]),
];
