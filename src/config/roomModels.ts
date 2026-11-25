import { z } from "@/lib/zod";

import boundsJson from "./modelBounds.json";
import type { RoomId } from "./rooms";

/**
 * The textured furniture of the interior rooms (stage 15G, docs/adr/0022): which models each room
 * loads, how big each one is (the footprint the layout and the walk grid use), where a lamp's light
 * goes and where the shelves of a bookcase are. Plain data; the models themselves are rows of
 * `models.manifest.json`, packed by `npm run models:bake` into one atlas group per room.
 */

const size = z.object({
  width: z.number().positive(),
  height: z.number().positive(),
  depth: z.number().positive(),
});

/** The size of every atlas model in metres (x, y, z), written by `npm run models:bake`. */
const MODEL_SIZES: Readonly<Record<string, z.infer<typeof size>>> = z
  .record(z.string(), size)
  .parse(boundsJson);

export interface ModelSize {
  width: number;
  height: number;
  depth: number;
}

/** The baked size of a model (before the item's `scale`); throws for a model the bake did not write. */
export function modelSize(id: string): ModelSize {
  const found = MODEL_SIZES[id];
  if (!found) throw new Error(`No baked size for model "${id}" (run npm run models:bake)`);
  return found;
}

/** The ids of every model with a baked size (a test checks them against the manifest). */
export const MODEL_SIZE_IDS: readonly string[] = Object.keys(MODEL_SIZES);

/**
 * The models a room loads before it is built (`RoomPrefetcher`, the offline render). Every model a
 * room's items use is listed, and nothing else (`roomModels.test.ts`); all of one room are in the
 * atlas group of that room, so the furniture is one mesh and one draw call.
 */
export const ROOM_MODEL_IDS: Readonly<Record<RoomId, readonly string[]>> = {
  cv: [
    "metal-office-desk",
    "school-chair-01",
    "wooden-bookshelf-worn",
    "green-chair-01",
    "classic-nightstand-01",
    "caged-hanging-light",
    "binder-notebook",
    "seadogs-compass",
  ],
  about: [
    "sofa-02",
    "coffee-table-round-01",
    "television-01",
    "chinese-console-table",
    "potted-plant-04",
    "rocking-chair-01",
    "marble-bust-01",
    "caged-hanging-light-about",
  ],
  posts: [
    "mid-century-lounge-chair",
    "chinese-stool",
    "wooden-display-shelves-01",
    "steel-frame-shelves-01",
    "gothic-commode-01",
    "round-wooden-table-02",
  ],
  contact: [
    "wooden-table-03",
    "dining-chair-02",
    "painted-wooden-bench",
    "wooden-table-02",
    "chinese-armchair",
  ],
};

/** A model stands this far off the wall it is placed against (the skirting and the panelling stand 0.07 proud). */
export const ROOM_MODEL_WALL_GAP = 0.08;

/**
 * Where a model lamp's light goes: a point in the model's own frame (metres from the middle of its
 * foot; the item's `y` and `scale` are applied on top). The room puts an "anchor:lamp" there.
 */
export const ROOM_MODEL_LAMPS: Readonly<Record<string, { x: number; y: number; z: number }>> = {
  "caged-hanging-light": { x: 0, y: 0.12, z: 0 },
  "caged-hanging-light-about": { x: 0, y: 0.12, z: 0 },
};

/** The boards of a bookcase model that books may stand on, so a shelf is never bare. */
export interface ShelfSpec {
  /** Width between the two sides, centred on the model. */
  innerWidth: number;
  /** Heights of the tops of the boards (metres above the floor), lowest first. */
  boardTops: readonly number[];
  /** The height of the shelf above the highest board (to its top). */
  topHeight: number;
  /** Books stand this deep, their front at `frontZ` (the model's own frame). */
  bookDepth: number;
  frontZ: number;
}

export const ROOM_MODEL_SHELVES: Readonly<Record<string, ShelfSpec>> = {
  "wooden-bookshelf-worn": {
    innerWidth: 1.24,
    boardTops: [0.1, 0.4, 0.68, 0.96, 1.28, 1.66],
    topHeight: 2.03,
    bookDepth: 0.34,
    frontZ: 0.2,
  },
  "steel-frame-shelves-01": {
    innerWidth: 1,
    boardTops: [0.14, 0.64, 1.14, 1.66],
    topHeight: 2.12,
    bookDepth: 0.3,
    frontZ: 0.2,
  },
};

/**
 * What a model item stands in for when its model did not load: the procedural piece of furniture
 * with the same job. `none` draws nothing (a small thing on a table).
 */
export const MODEL_ROLES = ["desk", "seat", "shelf", "table", "lamp", "none"] as const;
export type ModelRole = (typeof MODEL_ROLES)[number];

/** The procedural stand-ins (`fallbackItem`): the seat's cushion, the bookshelf's rows, a table's chest. */
export const MODEL_FALLBACK = {
  seatCushion: "#2c3e5a",
  /** Boards of a stand-in bookshelf per metre of its height. */
  shelvesPerMetre: 3,
  bookcaseSeed: 11,
} as const;
