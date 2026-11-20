import { Group, Matrix4 } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { SQUARE_MODELS } from "@/config/models";
import { FENCE } from "@/config/props";

import { MeshBatch } from "@/three/geometry/batch";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import { block } from "./parts/style";

export interface FenceOptions {
  /** Number of fence segments (a post at each end of each segment). */
  segments: number;
}

/**
 * The fence from the baked segment model (docs/adr/0021), one segment long and starting at the
 * origin like the procedural one: a row of copies, one merged mesh.
 */
function modelFence(options: FenceOptions, mats: MaterialSet, models: ModelSet): Group {
  const batch = new MeshBatch();
  for (let i = 0; i < options.segments; i += 1) {
    batch.add(
      models.geometryOf(SQUARE_MODELS.fence),
      new Matrix4().makeTranslation(i * FENCE.segmentLength, 0, 0),
    );
  }
  const group = new Group();
  group.name = "fence";
  group.add(batch.toMesh("fence", mats.flat, { cast: true, receive: true }));
  return group;
}

/**
 * A wooden fence along +x from the origin: posts every `FENCE.segmentLength` and rails between
 * them, one merged mesh ("timber"). Instance a one-segment prototype for the runs of the square.
 */
export function createFence(options: FenceOptions, mats: MaterialSet, models?: ModelSet): Group {
  if (models?.has(SQUARE_MODELS.fence)) return modelFence(options, mats, models);
  const batch = new MeshBatch();
  const length = options.segments * FENCE.segmentLength;

  for (let i = 0; i <= options.segments; i += 1) {
    batch.add(
      block({
        size: { x: FENCE.postSize, y: FENCE.postHeight, z: FENCE.postSize },
        at: { x: i * FENCE.segmentLength, y: FENCE.postHeight / 2, z: 0 },
        surface: "timber",
        color: BUILDER_COLORS.fence,
        omit: ["ny"],
      }),
    );
  }
  for (const y of FENCE.railLevels) {
    batch.add(
      block({
        size: { x: length, y: FENCE.railHeight, z: FENCE.railDepth },
        at: { x: length / 2, y, z: 0 },
        surface: "timber",
        color: BUILDER_COLORS.fence,
      }),
    );
  }

  const group = new Group();
  group.name = "fence";
  group.add(batch.toMesh("timber", mats.timber, { cast: true, receive: true }));
  return group;
}
