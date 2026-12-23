import { LAMP_POST } from "../lampPost";
import type { CircleObstacle, RectObstacle } from "../world";
import { GARDEN_FLOWER_BEDS } from "./beds";
import {
  FIRE_PIT,
  GARDEN_PLANTERS,
  PICNIC_TABLE,
  PICNIC_TABLE_ACROSS,
  TOOL_CORNER,
  planterSize,
} from "./camp";
import { GARDEN_LAMPS } from "./lamps";
import { GARDEN_BOUNDS } from "./layout";
import { CONIFER_SOLID_RADIUS_M, GARDEN_CONIFERS, GARDEN_TOPIARY, TOPIARY_SHAPES } from "./plants";
import { GARDEN_HUB, BIRD_BATH, ROSE_BEDS, ROSE_HEDGE, roseBedCenters } from "./roses";
import {
  GARDEN_BENCH,
  GARDEN_BENCHES,
  GARDEN_PERGOLA,
  ROSE_ARCH,
  archPostX,
  pergolaPostSpots,
} from "./structures";
import { GARDEN_POND, GARDEN_STREAM, streamRuns, type Oval } from "./water";

/**
 * The garden's solid parts for the navigation grid (stage 12B): the beds, the water (the pond and
 * the basin as strips across, the stream either side of the bridge), the bird bath, the pergola's
 * posts, the benches and the arch's posts. The paths, the plaza, the bridge deck and the ground
 * under the pergola stay walkable. Everything is derived from the data files: move a bed and the
 * grid follows.
 */

type GardenObstacle = RectObstacle | CircleObstacle;

const HALF = 1 / 2;

function rect(
  id: string,
  x: number,
  z: number,
  width: number,
  depth: number,
  yawDeg = 0,
): RectObstacle {
  return { kind: "rect", id, center: { x, y: 0, z }, yawDeg, width, depth };
}

function circle(id: string, x: number, z: number, radius: number): CircleObstacle {
  return { kind: "circle", id, center: { x, y: 0, z }, radius };
}

/**
 * An oval as strips across it: each strip is as high as the oval is at the strip's edge nearest
 * the middle, so the strips cover the oval (a little more than it).
 */
function ovalSlabs(id: string, oval: Oval, slabs: number, grow = 0): RectObstacle[] {
  const { center, radiusX, radiusZ } = oval;
  const rx = radiusX + grow;
  const rz = radiusZ + grow;
  const width = (rx * 2) / slabs;
  return Array.from({ length: slabs }, (_, index) => {
    const left = -rx + index * width;
    const right = left + width;
    // The slab's edge nearest the middle (0 when the middle lies within the slab).
    const nearest = left <= 0 && right >= 0 ? 0 : Math.min(Math.abs(left), Math.abs(right));
    const half = rz * Math.sqrt(Math.max(0, 1 - (nearest / rx) ** 2));
    return rect(`${id}:${index}`, center.x + left + width / 2, center.z, width, half * 2);
  }).filter((slab) => slab.depth > 0);
}

/** The four rose beds with the hedge blocks at their corners. */
function roseObstacles(): GardenObstacle[] {
  const size = ROSE_HEDGE.size;
  return [
    ...roseBedCenters().map((center, index) =>
      rect(
        `garden:rose-bed-${index}`,
        center.x,
        center.z,
        ROSE_BEDS.width + size,
        ROSE_BEDS.depth + size,
      ),
    ),
    circle("garden:bird-bath", GARDEN_HUB.x, GARDEN_HUB.z, BIRD_BATH.bowl.radiusTop),
  ];
}

/** The stream either side of the bridge, and the basin at its end. */
function streamObstacles(): GardenObstacle[] {
  const { z, width, basin } = GARDEN_STREAM;
  return [
    ...streamRuns().map((piece, index) =>
      rect(
        `garden:stream-${index}`,
        (piece.from + piece.to) * HALF,
        z,
        piece.to - piece.from,
        width,
      ),
    ),
    ...ovalSlabs("garden:basin", basin.oval, basin.obstacleSlabs),
  ];
}

function structureObstacles(): GardenObstacle[] {
  const posts = pergolaPostSpots().map(({ side, index, x, z }) =>
    circle(`garden:pergola-post-${side}-${index}`, x, z, GARDEN_PERGOLA.obstacleRadius),
  );
  const arch = ([-1, 1] as const).map((side) =>
    rect(
      `garden:arch-post-${side}`,
      archPostX(side),
      ROSE_ARCH.z,
      ROSE_ARCH.postSize,
      ROSE_ARCH.depth + ROSE_ARCH.postSize,
    ),
  );
  const benches = GARDEN_BENCHES.map((bench) =>
    rect(
      `garden:bench-${bench.id}`,
      bench.x,
      bench.z,
      GARDEN_BENCH.length,
      GARDEN_BENCH.depth,
      bench.yawDeg,
    ),
  );
  return [...posts, ...arch, ...benches];
}

/**
 * The rosemary rows in the north east with the lane between them and the strip behind them up to
 * the fence, as one block: the character cannot walk in the lane, which read as walking through the
 * bed, nor behind the tool wall that stands in front of the rows. The wall's own obstacle reaches
 * back to this block's front, so no gap is left between them.
 */
const ROSEMARY_BED_PREFIX = "rosemary-";

function rosemaryBlock(): RectObstacle & { frontZ: number } {
  const rows = GARDEN_FLOWER_BEDS.filter((bed) => bed.id.startsWith(ROSEMARY_BED_PREFIX));
  const minX = Math.min(...rows.map((bed) => bed.center.x - bed.width * HALF));
  const maxX = Math.max(...rows.map((bed) => bed.center.x + bed.width * HALF));
  const frontZ = Math.max(...rows.map((bed) => bed.center.z + bed.depth * HALF));
  const backZ = GARDEN_BOUNDS.minZ;
  return {
    ...rect(
      "garden:rosemary-block",
      (minX + maxX) * HALF,
      (backZ + frontZ) * HALF,
      maxX - minX,
      frontZ - backZ,
    ),
    frontZ,
  };
}

/**
 * The fire-pit corner and the tool corner (`camp.ts`): the pit, the picnic table, the planter boxes,
 * the tool wall, the workbench and the bucket. They are drawn on every tier and with or without the
 * models (the stand-ins have the models' sizes), so each obstacle always has something to block it.
 */
function campObstacles(): GardenObstacle[] {
  const { wall, workbench, items, bucketRadius } = TOOL_CORNER;
  const { frontZ: rosemaryFrontZ, ...block } = rosemaryBlock();
  const wallFrontZ = wall.center.z + wall.obstacleDepth * HALF;
  return [
    circle("garden:fire-pit", FIRE_PIT.at.x, FIRE_PIT.at.z, FIRE_PIT.solidRadius),
    rect(
      "garden:picnic-table",
      PICNIC_TABLE.at.x,
      PICNIC_TABLE.at.z,
      PICNIC_TABLE.length,
      PICNIC_TABLE_ACROSS,
      PICNIC_TABLE.at.yawDeg,
    ),
    ...GARDEN_PLANTERS.map((planter) => {
      const size = planterSize(planter);
      return rect(
        `garden:planter:${planter.id}`,
        planter.x,
        planter.z,
        size.width,
        size.depth,
        planter.yawDeg,
      );
    }),
    // From the rosemary block's front to the wall's front: nothing is left to walk behind the wall.
    rect(
      "garden:tool-wall",
      wall.center.x,
      (rosemaryFrontZ + wallFrontZ) * HALF,
      wall.width,
      wallFrontZ - rosemaryFrontZ,
    ),
    block,
    rect("garden:workbench", workbench.at.x, workbench.at.z, workbench.width, workbench.depth),
    circle("garden:bucket", items.bucket.x, items.bucket.z, bucketRadius),
  ];
}

/** The conifers' trunks and the clipped boxwood (both are built on every tier, `plants.ts`). */
function plantObstacles(): GardenObstacle[] {
  return [
    ...GARDEN_CONIFERS.map((tree) =>
      circle(`garden:conifer:${tree.id}`, tree.x, tree.z, CONIFER_SOLID_RADIUS_M * tree.scale),
    ),
    ...GARDEN_TOPIARY.map((bush) =>
      circle(`garden:topiary:${bush.id}`, bush.x, bush.z, TOPIARY_SHAPES.solidRadius * bush.scale),
    ),
  ];
}

export function gardenObstacles(): GardenObstacle[] {
  return [
    ...roseObstacles(),
    ...GARDEN_FLOWER_BEDS.map((bed) =>
      rect(`garden:bed:${bed.id}`, bed.center.x, bed.center.z, bed.width, bed.depth),
    ),
    ...ovalSlabs("garden:pond", GARDEN_POND.oval, GARDEN_POND.obstacleSlabs),
    ...streamObstacles(),
    ...structureObstacles(),
    ...campObstacles(),
    ...plantObstacles(),
    ...GARDEN_LAMPS.map((lamp) =>
      circle(`garden:lamp:${lamp.id}`, lamp.x, lamp.z, LAMP_POST.solidRadius),
    ),
  ];
}
