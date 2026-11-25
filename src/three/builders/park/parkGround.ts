import { PARK_PADS, PARK_PATHS } from "@/config/park";
import type { GroundBox } from "@/config/districts";

import { between, mulberry32 } from "@/three/geometry/rng";
import { shadeHex } from "@/three/geometry/shade";

import { block } from "../parts/style";
import { flatQuad } from "../garden/parts";
import type { ParkBatches } from "./batches";

const HALF = 1 / 2;
/** The tiles lie this far over the seam sheet (no z-fighting). */
const TILE_LIFT = 0.002;

/** The paths of the park: grey strips over the lawn floor (the ring, the main path, the spurs). */
export function addPaths(batches: ParkBatches): void {
  for (const strip of PARK_PATHS.strips) {
    batches.flat.add(flatQuad(strip, PARK_PATHS.lift, PARK_PATHS.color));
  }
}

/** A low timber border round a pad: four boxes just outside its edge. */
function addBorder(batches: ParkBatches, box: GroundBox): void {
  const { border } = PARK_PADS;
  const width = box.maxX - box.minX;
  const depth = box.maxZ - box.minZ;
  const centerX = (box.minX + box.maxX) * HALF;
  const centerZ = (box.minZ + box.maxZ) * HALF;
  const y = border.height * HALF;
  for (const side of [-1, 1]) {
    batches.timber.add(
      block({
        size: { x: width + border.width * 2, y: border.height, z: border.width },
        at: { x: centerX, y, z: centerZ + side * (depth / 2 + border.width / 2) },
        surface: "timber",
        color: border.color,
        omit: ["ny"],
      }),
    );
    batches.timber.add(
      block({
        size: { x: border.width, y: border.height, z: depth },
        at: { x: centerX + side * (width / 2 + border.width / 2), y, z: centerZ },
        surface: "timber",
        color: border.color,
        omit: ["ny"],
      }),
    );
  }
}

/**
 * Rubber safety flooring (stage 15E'): a dark sheet of seam colour with square tiles laid on it,
 * each a little inside its cell (so the seams show) and its own shade.
 */
function addRubberTiles(batches: ParkBatches, box: GroundBox, color: string, seed: number): void {
  const { rubber, lift } = PARK_PADS;
  const random = mulberry32(seed);
  batches.flat.add(flatQuad(box, lift, shadeHex(color, rubber.seamShade)));
  const inset = rubber.seam * HALF;
  const columns = Math.ceil((box.maxX - box.minX) / rubber.tile);
  const rows = Math.ceil((box.maxZ - box.minZ) / rubber.tile);
  for (let column = 0; column < columns; column += 1) {
    for (let row = 0; row < rows; row += 1) {
      const minX = box.minX + column * rubber.tile;
      const minZ = box.minZ + row * rubber.tile;
      const tile: GroundBox = {
        minX: minX + inset,
        maxX: Math.min(minX + rubber.tile, box.maxX) - inset,
        minZ: minZ + inset,
        maxZ: Math.min(minZ + rubber.tile, box.maxZ) - inset,
      };
      const shade = between(random, rubber.shade.min, rubber.shade.max);
      batches.flat.add(flatQuad(tile, lift + TILE_LIFT, shadeHex(color, shade)));
    }
  }
}

/**
 * The pads under the equipment: rubber (laid in tiles) or sand, each with a timber border. The
 * rubber pads' seed is the style's seed plus the pad's index, so each is laid differently.
 */
export function addPads(batches: ParkBatches): void {
  PARK_PADS.list.forEach((pad, index) => {
    if (pad.rubber) {
      addRubberTiles(batches, pad.box, pad.color, PARK_PADS.rubber.seed + index);
    } else {
      batches.flat.add(flatQuad(pad.box, PARK_PADS.lift, pad.color));
    }
    addBorder(batches, pad.box);
  });
}
