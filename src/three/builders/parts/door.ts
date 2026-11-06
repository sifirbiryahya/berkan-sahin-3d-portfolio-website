import { BufferAttribute, Color, Group, type BufferGeometry, type Matrix4 } from "three";

import { BUILDER_COLORS, HOUSE, type HousePalette } from "@/config/builders";

import { MeshBatch } from "@/three/geometry/batch";
import { place, placementMatrix, quadGeometry } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { block } from "./style";

const { door: DOOR, plinth: PLINTH } = HOUSE;
const HIDDEN = ["nz", "ny"] as const;

/** Stone doorway (posts, lintel) and the step in front of it, in the front wall's frame. */
export function addDoorFrame(stone: MeshBatch, frontWall: Matrix4, palette: HousePalette): void {
  const postX = DOOR.width / 2 + DOOR.postWidth / 2;
  const postHeight = DOOR.height + DOOR.lintelHeight;
  for (const side of [-1, 1]) {
    stone.add(
      block({
        size: { x: DOOR.postWidth, y: postHeight, z: DOOR.postDepth },
        at: { x: side * postX, y: postHeight / 2, z: DOOR.postDepth / 2 },
        surface: "stone",
        color: palette.stone,
        omit: HIDDEN,
      }),
      frontWall,
    );
  }
  stone.add(
    block({
      size: {
        x: DOOR.width + DOOR.postWidth * 2 + DOOR.lintelOverhang * 2,
        y: DOOR.lintelHeight,
        z: DOOR.postDepth,
      },
      at: { x: 0, y: DOOR.height + DOOR.lintelHeight / 2, z: DOOR.postDepth / 2 },
      surface: "stone",
      color: palette.stone,
      omit: HIDDEN,
    }),
    frontWall,
  );
  stone.add(
    block({
      size: {
        x: DOOR.width + DOOR.postWidth * 2 + DOOR.step.extraWidth,
        y: DOOR.step.height,
        z: DOOR.step.depth,
      },
      at: { x: 0, y: DOOR.step.height / 2, z: PLINTH.overhang + DOOR.step.depth / 2 },
      surface: "stone",
      color: palette.stone,
      omit: HIDDEN,
    }),
    frontWall,
  );
}

const glowColor = new Color();
const COLOR_COMPONENTS = 3;
const HALF = 1 / 2;

/**
 * The light of the room behind the door: a glowing quad on the wall, in the door's size. The closed
 * leaf stands in front of it; swinging open reveals it. It joins the shared glass batch (the same
 * unlit warm material as the windows), so it costs neither a mesh nor a material.
 */
export function addDoorGlow(glass: MeshBatch, frontWall: Matrix4): void {
  const { columns, rows } = DOOR.glow;
  const pane = quadGeometry(DOOR.width, DOOR.height, columns, rows);
  paintDoorGlow(pane);
  place(pane, { position: { x: 0, y: DOOR.height / 2, z: DOOR.glow.inset } });
  glass.add(pane, frontWall);
}

/**
 * How bright the room behind the door looks at a point of the doorway: 1 at the bright spot (low,
 * in the middle), falling to `edgeBrightness` at the frame. `u` runs -1..1 across the door, `v`
 * 0..1 from the floor to the lintel.
 */
export function doorGlowIntensity(u: number, v: number): number {
  const { edgeBrightness, focusHeightFraction, falloffPower } = DOOR.glow;
  const vertical =
    v < focusHeightFraction
      ? (focusHeightFraction - v) / focusHeightFraction
      : (v - focusHeightFraction) / (1 - focusHeightFraction);
  const distance = Math.min(1, Math.hypot(u, vertical));
  return 1 - (1 - edgeBrightness) * distance ** falloffPower;
}

/** Gives the quad (centred on the origin) its vertex colours: the warm light, shaded by depth. */
function paintDoorGlow(pane: BufferGeometry): void {
  glowColor.set(BUILDER_COLORS.glow).multiplyScalar(DOOR.glow.brightness);
  const positions = pane.getAttribute("position");
  const colors = new Float32Array(positions.count * COLOR_COMPONENTS);
  for (let i = 0; i < positions.count; i += 1) {
    const u = positions.getX(i) / (DOOR.width / 2);
    const v = positions.getY(i) / DOOR.height + HALF;
    const intensity = doorGlowIntensity(u, v);
    colors[i * COLOR_COMPONENTS] = glowColor.r * intensity;
    colors[i * COLOR_COMPONENTS + 1] = glowColor.g * intensity;
    colors[i * COLOR_COMPONENTS + 2] = glowColor.b * intensity;
  }
  pane.setAttribute("color", new BufferAttribute(colors, COLOR_COMPONENTS));
}

/**
 * The door: a leaf of planks (its own mesh, "door") on a hinge pivot at the left edge, so it can
 * be swung open by turning the pivot about y (a negative angle swings it out into the plaza). The group is placed in the house frame.
 */
export function createDoorLeaf(depth: number, palette: HousePalette, mats: MaterialSet): Group {
  const batch = new MeshBatch().add(
    block({
      size: { x: DOOR.width, y: DOOR.height, z: DOOR.thickness },
      at: { x: DOOR.width / 2, y: DOOR.height / 2, z: 0 },
      surface: "planks",
      color: palette.door,
    }),
  );
  const pivot = new Group();
  pivot.name = "door-pivot";
  pivot.position.set(-DOOR.width / 2, 0, depth / 2 + PLINTH.overhang + DOOR.thickness / 2);
  pivot.add(batch.toMesh("door", mats.planks, { receive: true }));
  return pivot;
}

/** Matrix of the front wall's ground storey: its frame sits on the wall surface at the door. */
export function frontWallMatrix(depth: number, storeyY = 0, overhang = 0): Matrix4 {
  return placementMatrix({ position: { x: 0, y: storeyY, z: depth / 2 + overhang } });
}
