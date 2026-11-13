import { Group, Mesh, type Matrix4 } from "three";

import {
  PLAYGROUND_NAMES,
  SANDBOX,
  SEESAW,
  SEESAW_REST_TILT,
  SLIDE,
  SWING_SET,
  swingSeatOffsets,
  type PlaygroundItem,
} from "@/config/playground";
import { degToRad } from "@/lib/geometry";

import { MeshBatch } from "@/three/geometry/batch";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { mergeOrThrow } from "@/three/geometry/merge";
import { place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import type { PlaygroundParts } from "./parts";
import { sandboxParts } from "./sandbox";
import { seesawBaseParts, seesawPlankParts } from "./seesaw";
import { slideParts } from "./slide";
import { swingFrameParts, swingSeatParts } from "./swingSet";

const SHADOWS = { cast: true, receive: true } as const;

/** The matrix that puts an item's own frame into the corner's frame. */
function itemMatrix(item: PlaygroundItem): Matrix4 {
  return instanceMatrix({ x: item.at.x, y: 0, z: item.at.z }, item.yawDeg);
}

/** An empty object standing where an item stands in the corner (for the moving parts). */
function itemFrame(item: PlaygroundItem): Group {
  const frame = new Group();
  frame.position.set(item.at.x, 0, item.at.z);
  frame.rotation.y = degToRad(item.yawDeg);
  return frame;
}

function movingMesh(name: string, parts: ReturnType<typeof swingSeatParts>, mats: MaterialSet) {
  const mesh = new Mesh(mergeOrThrow(parts, name), mats.flat);
  mesh.name = name;
  // Moving parts cast no shadow: the shadow map is drawn once and would freeze them mid-swing.
  mesh.castShadow = false;
  return mesh;
}

/**
 * The playground corner: the fixed parts of all four items merged into two static meshes (timber
 * and paint, one draw call each), plus the moving parts as their own meshes on pivots (each swing
 * seat). Built in the corner's own frame at the origin: the world build places it
 * at `PLAYGROUND.center`, turned by its yaw. The moving parts are found by `PLAYGROUND_NAMES` (the
 * pivot objects carry the names).
 */
export function createPlayground(mats: MaterialSet): Group {
  const wood = new MeshBatch();
  const paint = new MeshBatch();
  const add = (parts: PlaygroundParts, item: PlaygroundItem) => {
    const matrix = itemMatrix(item);
    for (const part of parts.wood) wood.add(part, matrix);
    for (const part of parts.paint) paint.add(part, matrix);
  };
  add(swingFrameParts(), SWING_SET.item);
  add(slideParts(), SLIDE.item);
  add(seesawBaseParts(), SEESAW.item);
  // The plank rests tilted on its fulcrum (it is not animated): part of the static paint.
  add(
    {
      wood: [],
      paint: seesawPlankParts().map((part) =>
        place(part, {
          rotation: { x: 0, y: 0, z: SEESAW_REST_TILT },
          position: { x: 0, y: SEESAW.pivotHeight, z: 0 },
        }),
      ),
    },
    SEESAW.item,
  );
  add(sandboxParts(), SANDBOX.item);

  const group = new Group();
  group.name = PLAYGROUND_NAMES.group;
  group.add(
    wood.toMesh("playground:wood", mats.timber, SHADOWS),
    paint.toMesh("playground:paint", mats.flat, SHADOWS),
  );

  const swings = itemFrame(SWING_SET.item);
  swingSeatOffsets().forEach((x, index) => {
    const pivot = new Group();
    pivot.name = PLAYGROUND_NAMES.swingSeat(index);
    pivot.position.set(x, SWING_SET.beamHeight, 0);
    pivot.add(movingMesh(`${pivot.name}:mesh`, swingSeatParts(), mats));
    swings.add(pivot);
  });

  group.add(swings);
  return group;
}
