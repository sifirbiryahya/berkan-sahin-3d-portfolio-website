import { CircleGeometry, Group, type BufferGeometry } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { FLAG_WAVE } from "@/config/flora";
import { CASTLE } from "@/config/scenery";

import { paint, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { between, mulberry32 } from "@/three/geometry/rng";
import {
  coneGeometry,
  cylinderGeometry,
  icosphereGeometry,
  jitterVertices,
  place,
  quadGeometry,
} from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import type { ModelSet } from "@/three/models/modelSet";

import { addModelFortress, hasCastleModels } from "./parts/castleModels";
import { boulderGeometries, paintRock, rockMassGeometry } from "./parts/rockMass";
import { block, styled } from "./parts/style";
import { flagClothParts, prepareFlagWave } from "./parts/waveFlag";

const QUARTER_TURN = Math.PI / 2;
const PYRAMID_SIDES = 4;
const EIGHTH_TURN = QUARTER_TURN / 2;
const KEEP_FACES = [
  { x: 0, z: 1, yaw: 0 },
  { x: 1, z: 0, yaw: QUARTER_TURN },
  { x: 0, z: -1, yaw: Math.PI },
  { x: -1, z: 0, yaw: -QUARTER_TURN },
] as const;
const TREE_DETAIL = 0;
/** Seed of the boulders at the foot of the island (any fixed number). */
const BOULDERS_SEED = 19;
const POLE_COLOR = "#5b4a3a";
/** Corner turrets on the keep: size relative to the keep tower. */
const TURRET = { radius: 0.4, height: 0.55, roofRadius: 0.55, roofHeight: 0.7 } as const;

/** Name of the mesh that holds the flag cloths (they wave in the scene). */
export const CASTLE_FLAGS_MESH = "flags";

/** Name of the first part of the position of the flag cloths: see `castleFlagAmplitude`. */
export function castleFlagAmplitude(): number {
  return FLAG_WAVE.amplitude * CASTLE.flag.width;
}

/** A cylinder tower with a conical roof; returns the height of the roof tip. */
function addTower(
  batches: { stone: MeshBatch; roof: MeshBatch },
  at: { x: number; z: number },
  baseY: number,
  spec: { radius: number; height: number; roofRadius: number; roofHeight: number },
  segments: number,
): number {
  const column = place(cylinderGeometry(spec.radius, spec.radius, spec.height, segments), {
    position: { x: at.x, y: baseY, z: at.z },
  });
  batches.stone.add(styled(column, "stone", CASTLE.towerColor));
  const spire = place(coneGeometry(spec.roofRadius, spec.roofHeight, segments), {
    position: { x: at.x, y: baseY + spec.height, z: at.z },
  });
  batches.roof.add(styled(spire, "roof", CASTLE.roofColor));
  return baseY + spec.height + spec.roofHeight;
}

/** A glowing window quad on a vertical face, `distance` from the axis along the direction `yaw`. */
function windowQuad(at: { x: number; y: number; z: number }, yaw: number): BufferGeometry {
  const { width, height, glow } = CASTLE.window;
  const pane = place(quadGeometry(width, height), {
    position: at,
    rotation: { x: 0, y: yaw, z: 0 },
  });
  return paint(pane, glow);
}

/**
 * A faraway castle on a rocky island, origin at the middle of the island (place it with its base at
 * y = 0): a rock with a grassy terrace, a keep with a tower and four turrets, five towers with
 * conical roofs joined by crenellated curtain walls, warm lit windows, a few trees and red flags.
 * Meshes: "island" (rock), "grass", "stone", "roof", "glass", "foliage" and "flags" (animated).
 */
export function createCastleIsland(mats: MaterialSet, models?: ModelSet): Group {
  const { island, keep, keepTower, towers, wall, merlon, window: windows, flag } = CASTLE;
  const top = island.top;
  const { terrace } = island;
  const keepBase = top + terrace.height;

  const colors = { light: island.rock, dark: island.rockDark };
  const extent = { bottom: island.bottom, top };
  const islandBatch = new MeshBatch().add(paintRock(rockMassGeometry(island), colors, extent));
  for (const boulder of boulderGeometries(island.boulders, BOULDERS_SEED, colors, extent)) {
    islandBatch.add(boulder);
  }
  const mound = place(
    cylinderGeometry(
      terrace.radius * terrace.crownShare,
      terrace.radius,
      terrace.height,
      terrace.segments,
    ),
    { position: { x: 0, y: top, z: 0 } },
  );
  jitterVertices(mound, terrace.jitter, mulberry32(terrace.seed), true);
  islandBatch.add(styled(mound, "rock", terrace.color));

  const meadow = place(
    prepare(new CircleGeometry(island.radiusTop - island.jitter, island.segments)),
    {
      position: { x: 0, y: top + island.grassLift, z: 0 },
      rotation: { x: -QUARTER_TURN, y: 0, z: 0 },
    },
  );
  const crown = place(
    prepare(
      new CircleGeometry(terrace.radius * terrace.crownShare - terrace.jitter, terrace.segments),
    ),
    {
      position: { x: 0, y: keepBase + island.grassLift, z: 0 },
      rotation: { x: -QUARTER_TURN, y: 0, z: 0 },
    },
  );
  const grassBatch = new MeshBatch()
    .add(paint(meadow, island.grass))
    .add(paint(crown, island.grass));

  const stone = new MeshBatch();
  const roof = new MeshBatch();
  const glass = new MeshBatch();
  const foliage = new MeshBatch();
  const flags = new MeshBatch();
  const tips: { x: number; y: number; z: number }[] = [];

  if (hasCastleModels(models)) {
    // The baked Castle Kit pieces (docs/adr/0021) are vertex-coloured: they join the flat mesh.
    tips.push(...addModelFortress(grassBatch, models, top, keepBase));
  } else {
    // The keep, a tower on top of it and a small turret on each corner.
    stone.add(
      block({
        size: { x: keep.width, y: keep.height, z: keep.depth },
        at: { x: 0, y: keepBase + keep.height / 2, z: 0 },
        surface: "stone",
        color: keep.color,
        omit: ["ny"],
      }),
    );
    const keepTop = keepBase + keep.height;
    const pyramid = place(
      coneGeometry(keep.width * Math.SQRT1_2, keep.pyramidHeight, PYRAMID_SIDES),
      {
        position: { x: 0, y: keepTop, z: 0 },
        rotation: { x: 0, y: EIGHTH_TURN, z: 0 },
      },
    );
    roof.add(styled(pyramid, "roof", CASTLE.roofColor));
    const spireTip = addTower(
      { stone, roof },
      { x: 0, z: 0 },
      keepTop,
      keepTower,
      keepTower.segments,
    );
    tips.push({ x: 0, y: spireTip, z: 0 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addTower(
          { stone, roof },
          { x: (sx * keep.width) / 2, z: (sz * keep.depth) / 2 },
          keepTop,
          {
            radius: keepTower.radius * TURRET.radius,
            height: keepTower.height * TURRET.height,
            roofRadius: keepTower.radius * TURRET.roofRadius,
            roofHeight: keepTower.roofHeight * TURRET.roofHeight,
          },
          keepTower.segments,
        );
      }
    }

    // Warm lit windows on every face of the keep.
    for (const face of KEEP_FACES) {
      const half = face.x === 0 ? keep.depth / 2 : keep.width / 2;
      const span = face.x === 0 ? keep.width : keep.depth;
      for (let i = 0; i < windows.perKeepFace; i += 1) {
        const along = ((i + 1 / 2) / windows.perKeepFace - 1 / 2) * span * windows.spanShare;
        const sideways = face.x === 0 ? { x: along, z: half } : { x: half, z: along };
        glass.add(
          windowQuad(
            {
              x: sideways.x + face.x * windows.inset,
              y: keepBase + keep.height * windows.keepHeightShare + (i % 2) * windows.height,
              z: sideways.z + face.z * windows.inset,
            },
            face.yaw,
          ),
        );
      }
    }

    // Towers at their own heights, with a window each (facing away from the middle).
    towers.forEach((spec) => {
      const tip = addTower({ stone, roof }, spec, top, spec, CASTLE.towerSegments);
      tips.push({ x: spec.x, y: tip, z: spec.z });
      const outward = Math.atan2(spec.x, spec.z);
      for (let i = 0; i < windows.perTower; i += 1) {
        glass.add(
          windowQuad(
            {
              x:
                spec.x +
                Math.sin(outward) *
                  (spec.radius * Math.cos(Math.PI / CASTLE.towerSegments) + windows.inset),
              y: top + spec.height * windows.towerHeightShare,
              z:
                spec.z +
                Math.cos(outward) *
                  (spec.radius * Math.cos(Math.PI / CASTLE.towerSegments) + windows.inset),
            },
            outward,
          ),
        );
      }
    });

    // Curtain walls between the towers, with crenellations along the tops.
    const length = wall.halfSize * 2;
    const merlons = Math.floor(length / merlon.spacing);
    for (const side of [-1, 1]) {
      for (const along of ["x", "z"] as const) {
        stone.add(
          block({
            size: {
              x: along === "x" ? length : wall.thickness,
              y: wall.height,
              z: along === "x" ? wall.thickness : length,
            },
            at: {
              x: along === "z" ? side * wall.halfSize : 0,
              y: top + wall.height / 2,
              z: along === "x" ? side * wall.halfSize : 0,
            },
            surface: "stone",
            color: CASTLE.towerColor,
            omit: ["ny"],
          }),
        );
        for (let i = 0; i < merlons; i += 1) {
          const offset = (i + 1 / 2) * merlon.spacing - wall.halfSize;
          stone.add(
            block({
              size: { x: merlon.size, y: merlon.height, z: merlon.size },
              at: {
                x: along === "x" ? offset : side * wall.halfSize,
                y: top + wall.height + merlon.height / 2,
                z: along === "x" ? side * wall.halfSize : offset,
              },
              surface: "stone",
              color: CASTLE.towerColor,
              omit: ["ny"],
            }),
          );
        }
      }
    }

    // Trees on the grass ring around the walls.
    const { trees } = CASTLE;
    const random = mulberry32(trees.seed);
    for (let i = 0; i < trees.count; i += 1) {
      const angle = between(random, 0, Math.PI * 2);
      const distance = between(random, trees.ring.min, trees.ring.max);
      const at = { x: Math.cos(angle) * distance, z: Math.sin(angle) * distance };
      const crownShape =
        i % 2 === 0
          ? place(
              jitterVertices(icosphereGeometry(trees.radius, TREE_DETAIL), trees.jitter, random),
              {
                position: { x: at.x, y: top + trees.height * trees.crownLift, z: at.z },
              },
            )
          : place(coneGeometry(trees.radius * trees.coneShare, trees.height, PYRAMID_SIDES + 2), {
              position: { x: at.x, y: top, z: at.z },
            });
      foliage.add(styled(crownShape, null, trees.color));
    }
  }

  // Flags on the tips of the spires: the poles are stone, the cloths wave.
  for (const [index, tip] of tips.entries()) {
    stone.add(
      styled(
        place(
          cylinderGeometry(flag.poleRadius, flag.poleRadius, flag.poleHeight, flag.poleSegments),
          {
            position: tip,
          },
        ),
        null,
        POLE_COLOR,
      ),
    );
    for (const part of flagClothParts({
      width: flag.width,
      height: flag.height,
      segments: FLAG_WAVE.segments,
      color: flag.color,
      amplitude: castleFlagAmplitude(),
      phase: index * FLAG_WAVE.phaseStep,
      at: {
        x: tip.x + flag.poleRadius,
        y: tip.y + flag.poleHeight - flag.height * flag.belowTip,
        z: tip.z,
      },
    })) {
      flags.add(part);
    }
  }

  const group = new Group();
  group.name = "castle-island";
  const flagMesh = flags.toMesh(CASTLE_FLAGS_MESH, mats.flat);
  prepareFlagWave(flagMesh.geometry, castleFlagAmplitude());
  group.add(
    islandBatch.toMesh("island", mats.rock, { receive: true }),
    // With the baked pieces this mesh holds the whole fortress (the grass discs, the towers, the
    // walls and the trees, all plain vertex colours); there is no roof, glass or foliage mesh then.
    grassBatch.toMesh("grass", mats.flat),
  );
  if (!stone.isEmpty) group.add(stone.toMesh("stone", mats.stone, { cast: true, receive: true }));
  if (!roof.isEmpty) group.add(roof.toMesh("roof", mats.roof, { cast: true }));
  if (!glass.isEmpty) group.add(glass.toMesh("glass", mats.glass));
  if (!foliage.isEmpty) group.add(foliage.toMesh("foliage", mats.foliage));
  group.add(flagMesh);
  void BUILDER_COLORS;
  return group;
}
