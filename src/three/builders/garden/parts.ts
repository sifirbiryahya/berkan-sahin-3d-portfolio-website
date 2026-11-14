import { Vector3, type BufferGeometry } from "three";

import type { GroundBox } from "@/config/districts";
import { GARDEN_WATER, type Oval, type StoneEdge } from "@/config/garden";

import { boxGeometry, place } from "@/three/geometry/shapes";

import { soup, type Triangle } from "../flowers/parts";
import { styled } from "../parts/style";

const TAU = Math.PI * 2;
const HALF = 0.5;

/** A flat sheet of one colour over a ground box, facing up, `y` above the ground. */
export function flatQuad(box: GroundBox, y: number, color: string): BufferGeometry {
  const a = new Vector3(box.minX, y, box.minZ);
  const b = new Vector3(box.maxX, y, box.minZ);
  const c = new Vector3(box.maxX, y, box.maxZ);
  const d = new Vector3(box.minX, y, box.maxZ);
  return soup(
    [
      [a, d, c],
      [a, c, b],
    ],
    color,
  );
}

/** A point on an oval's outline (`grow` metres outside it), at `angle` round its middle. */
function ovalPoint(oval: Oval, angle: number, grow = 0): Vector3 {
  return new Vector3(
    oval.center.x + (oval.radiusX + grow) * Math.cos(angle),
    0,
    oval.center.z + (oval.radiusZ + grow) * Math.sin(angle),
  );
}

/**
 * An oval sheet of water facing up at `y`: a fan of triangles, darker in the middle (the shade runs
 * from `GARDEN_WATER.shade[0]` there to `[1]` at the shore).
 */
export function ovalSheet(oval: Oval, y: number, color: string): BufferGeometry {
  const middle = new Vector3(oval.center.x, y, oval.center.z);
  const [deep, shore] = GARDEN_WATER.shade;
  const triangles: Triangle[] = [];
  for (let i = 0; i < oval.segments; i += 1) {
    const from = ovalPoint(oval, (i / oval.segments) * TAU).setY(y);
    const to = ovalPoint(oval, ((i + 1) / oval.segments) * TAU).setY(y);
    triangles.push([middle, to, from]);
  }
  return soup(triangles, color, (point) => {
    const across = Math.hypot(
      (point.x - oval.center.x) / oval.radiusX,
      (point.z - oval.center.z) / oval.radiusZ,
    );
    return deep + (shore - deep) * Math.min(1, across);
  });
}

/** A stone block (textured stone, no bottom) standing on the ground at `at`, turned by `yaw`. */
export function stoneBlock(
  size: { x: number; y: number; z: number },
  at: { x: number; z: number },
  yaw: number,
  color: string,
  lift = 0,
): BufferGeometry {
  const block = boxGeometry(size, ["ny"]);
  place(block, {
    rotation: { x: 0, y: yaw, z: 0 },
    position: { x: at.x, y: lift + size.y * HALF, z: at.z },
  });
  return styled(block, "stone", color);
}

/**
 * The blocks of a stone ring round an oval (`edge`): every other one a little darker. A block whose
 * middle `skip` says yes to is left out (where a stream runs through the ring).
 */
export function ovalEdge(
  oval: Oval,
  edge: StoneEdge,
  skip: (point: Vector3) => boolean = () => false,
): BufferGeometry[] {
  const blocks: BufferGeometry[] = [];
  for (let i = 0; i < edge.count; i += 1) {
    const here = ovalPoint(oval, ((i + HALF) / edge.count) * TAU, edge.offset);
    const before = ovalPoint(oval, (i / edge.count) * TAU, edge.offset);
    const after = ovalPoint(oval, ((i + 1) / edge.count) * TAU, edge.offset);
    if (skip(here)) continue;
    const length = before.distanceTo(after) * edge.overlap;
    // The block's own x axis lies along the outline there.
    const yaw = Math.atan2(-(after.z - before.z), after.x - before.x);
    blocks.push(
      stoneBlock(
        { x: length, y: edge.height, z: edge.width },
        here,
        yaw,
        i % 2 === 0 ? GARDEN_WATER.stone : GARDEN_WATER.stoneDark,
      ),
    );
  }
  return blocks;
}

/** A point inside an oval, `keepIn` of its radii, from two random numbers (evenly spread). */
export function ovalSpot(oval: Oval, keepIn: number, random: () => number): Vector3 {
  const angle = random() * TAU;
  const reach = Math.sqrt(random()) * keepIn;
  return new Vector3(
    oval.center.x + Math.cos(angle) * oval.radiusX * reach,
    0,
    oval.center.z + Math.sin(angle) * oval.radiusZ * reach,
  );
}

/** The golden ratio's fraction: stepping by it spreads points evenly over a unit interval. */
const GOLDEN_FRACTION = 0.618_033_988_75;

/**
 * The same items in an order whose every start (its first quarter, its first half) is spread
 * evenly over the whole list: taking a prefix (`takeScaled`) thins a bed without leaving a gap.
 */
export function spreadOrder<T>(items: readonly T[]): T[] {
  return items
    .map((item, index) => ({ item, key: (index * GOLDEN_FRACTION) % 1 }))
    .sort((a, b) => a.key - b.key)
    .map((entry) => entry.item);
}
