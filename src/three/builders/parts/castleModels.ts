import { Vector3, type BufferGeometry, type Matrix4 } from "three";

import { SQUARE_MODELS } from "@/config/models";
import { CASTLE } from "@/config/scenery";
import type { Vec3 } from "@/lib/geometry";

import type { MeshBatch } from "@/three/geometry/batch";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { between, mulberry32 } from "@/three/geometry/rng";
import type { ModelSet } from "@/three/models/modelSet";

const { towerBase, towerMid, towerRoof, wall } = SQUARE_MODELS.castle;
const QUARTER_TURN_DEG = 90;
const FULL_TURN_DEG = 360;
const scratchSize = new Vector3();

/** Do the baked Castle Kit pieces exist? (Otherwise the procedural castle is built.) */
export function hasCastleModels(models: ModelSet | undefined): models is ModelSet {
  return (
    models !== undefined &&
    [towerBase, towerMid, towerRoof, wall].every((id) => models.has(id)) &&
    models.has(SQUARE_MODELS.farTree.round)
  );
}

/** A copy of a model, scaled and moved (the geometry is the caller's: the batch takes it). */
function placed(
  models: ModelSet,
  id: string,
  at: Vec3,
  scale: number,
  yawDeg = 0,
): [BufferGeometry, Matrix4] {
  return [models.geometryOf(id), instanceMatrix(at, yawDeg, scale)];
}

/**
 * A stack of a base, `mids` mid pieces and a roof, each `scale` metres wide, its foot at `at`.
 * Returns the height of the roof tip above `at.y`.
 */
function addStack(
  batch: MeshBatch,
  models: ModelSet,
  at: Vec3,
  scale: number,
  mids: number,
): number {
  let y = at.y;
  const stack = [towerBase, ...Array.from({ length: mids }, () => towerMid), towerRoof];
  for (const id of stack) {
    batch.add(...placed(models, id, { ...at, y }, scale));
    y += models.boundsOf(id).max.y * scale;
  }
  return y;
}

/**
 * The castle of the island from the baked Castle Kit pieces (docs/adr/0021): the keep and the towers
 * are stacks (base, a mid piece with windows, a roof), the curtain walls rows of tiles between the
 * towers, the island's trees small far-tree models. Everything is vertex-coloured and joins `batch`
 * (the island's flat mesh). `baseY` is the top of the island, `keepBase` the top of the terrace the
 * keep stands on. Returns the tip of every spire, where the flag poles go.
 */
export function addModelFortress(
  batch: MeshBatch,
  models: ModelSet,
  baseY: number,
  keepBase: number,
): Vec3[] {
  const { model, towers, wall: wallSpec, trees } = CASTLE;
  const tips: Vec3[] = [];

  const keepTip = addStack(batch, models, { x: 0, y: keepBase, z: 0 }, model.keepScale, 1);
  tips.push({ x: 0, y: keepTip, z: 0 });
  for (const spec of towers) {
    const scale = spec.radius * 2 * model.towerWidthShare;
    const tip = addStack(batch, models, { x: spec.x, y: baseY, z: spec.z }, scale, 1);
    tips.push({ x: spec.x, y: tip, z: spec.z });
  }

  // The walls: each side is a whole number of tiles. A tile's length runs along z; the sides along
  // x are turned a quarter.
  const length = wallSpec.halfSize * 2;
  const tiles = Math.max(1, Math.round(length / model.wallScale));
  const tile = length / tiles;
  const tileScale = tile / models.boundsOf(wall).getSize(scratchSize).z;
  for (const side of [-1, 1]) {
    for (let i = 0; i < tiles; i += 1) {
      const along = (i + 1 / 2) * tile - wallSpec.halfSize;
      const eastWest = { x: side * wallSpec.halfSize, y: baseY, z: along };
      const northSouth = { x: along, y: baseY, z: side * wallSpec.halfSize };
      batch.add(...placed(models, wall, eastWest, tileScale));
      batch.add(...placed(models, wall, northSouth, tileScale, QUARTER_TURN_DEG));
    }
  }

  // Trees on the grass ring around the walls, from the far-tree models.
  const random = mulberry32(trees.seed);
  for (let i = 0; i < trees.count; i += 1) {
    const angle = between(random, 0, Math.PI * 2);
    const distance = between(random, trees.ring.min, trees.ring.max);
    const id = i % 2 === 0 ? SQUARE_MODELS.farTree.round : SQUARE_MODELS.farTree.pine;
    const at = { x: Math.cos(angle) * distance, y: baseY, z: Math.sin(angle) * distance };
    batch.add(...placed(models, id, at, model.treeScale, between(random, 0, FULL_TURN_DEG)));
  }
  return tips;
}
