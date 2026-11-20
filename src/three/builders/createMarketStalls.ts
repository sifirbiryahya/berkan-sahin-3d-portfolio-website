import { Group, type BufferGeometry } from "three";

import { SQUARE_MODELS } from "@/config/models";
import { MARKET_STALL, type PropSpot } from "@/config/props";

import { MeshBatch } from "@/three/geometry/batch";
import { instanceMatrix } from "@/three/geometry/instantiate";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import { block } from "./parts/style";

const HALF = 2;

/** The plain stall drawn when the stall models are missing: a counter, two posts, a roof slab. */
function fallbackStall(): BufferGeometry[] {
  const { counter, post, roof } = MARKET_STALL.fallback;
  const parts = [
    block({
      size: { x: counter.x, y: counter.y, z: counter.z },
      at: { x: 0, y: counter.y / HALF, z: 0 },
      surface: null,
      color: counter.color,
      omit: ["ny"],
    }),
    block({
      size: { x: roof.x, y: roof.y, z: roof.z },
      at: { x: 0, y: roof.lift, z: 0 },
      surface: null,
      color: roof.color,
      omit: ["ny"],
    }),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      block({
        size: { x: post.size, y: post.height, z: post.size },
        at: {
          x: (side * (counter.x - post.size)) / HALF,
          y: post.height / HALF,
          z: counter.z / HALF,
        },
        surface: null,
        color: post.color,
        omit: ["ny"],
      }),
    );
  }
  return parts;
}

/**
 * The market stalls of the square as one merged mesh on the flat material: each spot takes the stall
 * model of its index (the first red, the second green) with the goods of its list laid on the
 * counter (docs/adr/0021). A stall whose model is missing is drawn plain, so the click-blocking
 * circle of the navigation grid never stands empty. The goods of a stall without a model are
 * left out.
 */
export function createMarketStalls(
  spots: readonly PropSpot[],
  mats: MaterialSet,
  models?: ModelSet,
): Group {
  const batch = new MeshBatch();
  spots.forEach((spot, index) => {
    const stallId = SQUARE_MODELS.stalls[index % SQUARE_MODELS.stalls.length];
    const stall = instanceMatrix({ x: spot.x, y: 0, z: spot.z }, spot.yawDeg, spot.scale);
    if (!stallId || !models?.has(stallId)) {
      for (const part of fallbackStall()) batch.add(part, stall);
      return;
    }
    batch.add(models.geometryOf(stallId), stall);
    const goods = MARKET_STALL.goods[index % MARKET_STALL.goods.length] ?? [];
    for (const item of goods) {
      const goodId = SQUARE_MODELS.goods[item.good];
      if (!models.has(goodId)) continue;
      // The goods lie in the stall's frame: x along the counter, z across it.
      const local = instanceMatrix(
        { x: item.x, y: MARKET_STALL.counterHeight, z: item.z },
        item.yawDeg,
        item.scale,
      );
      batch.add(models.geometryOf(goodId), stall.clone().multiply(local));
    }
  });

  const group = new Group();
  group.name = "market-stalls";
  if (!batch.isEmpty) {
    group.add(batch.toMesh("stalls", mats.flat, { cast: true, receive: true }));
  }
  return group;
}
