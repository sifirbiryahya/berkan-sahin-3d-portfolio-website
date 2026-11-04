import { CircleGeometry, Group } from "three";

import { CASTLE } from "@/config/scenery";

import { paint, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { mulberry32 } from "@/three/geometry/rng";
import { coneGeometry, cylinderGeometry, jitterVertices, place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { block, styled } from "./parts/style";

const QUARTER_TURN = Math.PI / 2;
const PYRAMID_SIDES = 4;
const EIGHTH_TURN = QUARTER_TURN / 2;
const CORNERS = [
  { x: -1, z: -1 },
  { x: 1, z: -1 },
  { x: 1, z: 1 },
  { x: -1, z: 1 },
] as const;

/**
 * A faraway castle on a rocky island, origin at the middle of the island (place it with its base at
 * y = 0). Meshes: "island" (rock), "grass", "stone" (keep, towers, walls), "roof".
 */
export function createCastleIsland(mats: MaterialSet): Group {
  const { island, keep, tower, wall } = CASTLE;
  const top = island.top;

  const rock = cylinderGeometry(
    island.radiusTop,
    island.radiusBottom,
    top - island.bottom,
    island.segments,
  );
  place(rock, { position: { x: 0, y: island.bottom, z: 0 } });
  jitterVertices(rock, island.jitter, mulberry32(island.seed), true);
  const islandBatch = new MeshBatch().add(styled(rock, "rock", island.rock));

  const meadow = place(
    prepare(new CircleGeometry(island.radiusTop - island.jitter, island.segments)),
    {
      position: { x: 0, y: top + island.grassLift, z: 0 },
      rotation: { x: -QUARTER_TURN, y: 0, z: 0 },
    },
  );
  const grassBatch = new MeshBatch().add(paint(meadow, island.grass));

  const stone = new MeshBatch();
  const roof = new MeshBatch();

  // The keep, with a pyramid roof whose base is exactly the keep's square.
  stone.add(
    block({
      size: { x: keep.width, y: keep.height, z: keep.depth },
      at: { x: 0, y: top + keep.height / 2, z: 0 },
      surface: "stone",
      color: keep.color,
      omit: ["ny"],
    }),
  );
  const pyramid = place(coneGeometry(keep.width * Math.SQRT1_2, keep.roofHeight, PYRAMID_SIDES), {
    position: { x: 0, y: top + keep.height, z: 0 },
    rotation: { x: 0, y: EIGHTH_TURN, z: 0 },
  });
  roof.add(styled(pyramid, "roof", CASTLE.roofColor));

  // Four corner towers with conical roofs, joined by curtain walls.
  for (const corner of CORNERS) {
    const at = { x: corner.x * tower.offset, z: corner.z * tower.offset };
    const column = place(
      cylinderGeometry(tower.radius, tower.radius, tower.height, tower.segments),
      {
        position: { x: at.x, y: top, z: at.z },
      },
    );
    stone.add(styled(column, "stone", keep.color));
    const spire = place(coneGeometry(tower.roofRadius, tower.roofHeight, tower.segments), {
      position: { x: at.x, y: top + tower.height, z: at.z },
    });
    roof.add(styled(spire, "roof", CASTLE.roofColor));
  }
  const length = tower.offset * 2;
  for (const side of [-1, 1]) {
    for (const [sx, sz, along] of [
      [length, wall.thickness, "x"],
      [wall.thickness, length, "z"],
    ] as const) {
      stone.add(
        block({
          size: { x: sx, y: wall.height, z: sz },
          at: {
            x: along === "z" ? side * tower.offset : 0,
            y: top + wall.height / 2,
            z: along === "x" ? side * tower.offset : 0,
          },
          surface: "stone",
          color: keep.color,
          omit: ["ny"],
        }),
      );
    }
  }

  const group = new Group();
  group.name = "castle-island";
  group.add(
    islandBatch.toMesh("island", mats.rock, { receive: true }),
    grassBatch.toMesh("grass", mats.flat),
    stone.toMesh("stone", mats.stone, { cast: true, receive: true }),
    roof.toMesh("roof", mats.roof, { cast: true }),
  );
  return group;
}
