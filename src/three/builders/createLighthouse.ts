import { Group } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { LIGHTHOUSE } from "@/config/scenery";

import { MeshBatch } from "@/three/geometry/batch";
import { cylinderGeometry, place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { boulderGeometries, paintRock, rockMassGeometry } from "./parts/rockMass";
import { styled } from "./parts/style";

/** Seed of the boulders round the mole (any fixed number). */
const ROCKS_SEED = 41;

/**
 * A white stone lighthouse with a red band on a rocky mole, origin at the middle of the mole, the
 * water surface at about the mole's foot. Meshes: "mole" (rock), "stone" (tower, band, gallery),
 * "glass" (the glowing lantern room) and "roof" (the cap).
 */
export function createLighthouse(mats: MaterialSet): Group {
  const { mole, tower, band, gallery, lantern, cap } = LIGHTHOUSE;

  const colors = { light: mole.color, dark: mole.colorDark };
  const extent = { bottom: mole.bottom, top: mole.top };
  const moleBatch = new MeshBatch().add(paintRock(rockMassGeometry(mole), colors, extent));
  for (const boulder of boulderGeometries(LIGHTHOUSE.rocks, ROCKS_SEED, colors, extent)) {
    moleBatch.add(boulder);
  }

  const radiusAt = (y: number) =>
    tower.radiusBottom + ((tower.radiusTop - tower.radiusBottom) * y) / tower.height;
  const stone = new MeshBatch();
  const add = (
    radiusTop: number,
    radiusBottom: number,
    height: number,
    segments: number,
    y: number,
    color: string,
  ) =>
    stone.add(
      styled(
        place(cylinderGeometry(radiusTop, radiusBottom, height, segments), {
          position: { x: 0, y, z: 0 },
        }),
        "stone",
        color,
      ),
    );
  add(tower.radiusTop, tower.radiusBottom, tower.height, tower.segments, mole.top, tower.color);
  add(
    radiusAt(band.y + band.height) + band.grow,
    radiusAt(band.y) + band.grow,
    band.height,
    tower.segments,
    mole.top + band.y,
    band.color,
  );
  const towerTop = mole.top + tower.height;
  add(gallery.radius, gallery.radius, gallery.height, tower.segments, towerTop, gallery.color);

  const lanternBottom = towerTop + gallery.height;
  const glass = new MeshBatch().add(
    styled(
      place(cylinderGeometry(lantern.radius, lantern.radius, lantern.height, lantern.segments), {
        position: { x: 0, y: lanternBottom, z: 0 },
      }),
      null,
      BUILDER_COLORS.glow,
    ),
  );
  const roof = new MeshBatch().add(
    styled(
      place(cylinderGeometry(0, cap.radius, cap.height, cap.segments), {
        position: { x: 0, y: lanternBottom + lantern.height, z: 0 },
      }),
      "roof",
      cap.color,
    ),
  );

  const group = new Group();
  group.name = "lighthouse";
  group.add(
    moleBatch.toMesh("mole", mats.rock, { receive: true }),
    stone.toMesh("stone", mats.stone, { cast: true, receive: true }),
    glass.toMesh("glass", mats.glass),
    roof.toMesh("roof", mats.roof, { cast: true }),
  );
  return group;
}
