import { Group } from "three";

import { PIER } from "@/config/scenery";

import { MeshBatch } from "@/three/geometry/batch";
import { cylinderGeometry, place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { block, styled } from "./parts/style";

/** Length of the pier along +x. */
export const PIER_LENGTH = PIER.endX - PIER.startX;

/**
 * A wooden pier running along +x from the origin: a plank deck ("deck"), piles into the water and
 * mooring posts at the end ("timber"). Place the group at (PIER.startX, 0, PIER.z).
 */
export function createPier(mats: MaterialSet): Group {
  const deck = new MeshBatch().add(
    block({
      size: { x: PIER_LENGTH, y: PIER.deckThickness, z: PIER.width },
      at: { x: PIER_LENGTH / 2, y: PIER.deckTop - PIER.deckThickness / 2, z: 0 },
      surface: "planks",
      color: PIER.plank,
    }),
  );

  const timber = new MeshBatch();
  const pileTop = PIER.deckTop - PIER.deckThickness;
  const sideZ = PIER.width / 2 - PIER.pile.radius;
  for (let x = 0; x <= PIER_LENGTH; x += PIER.pile.spacing) {
    for (const side of [-1, 1]) {
      const pile = cylinderGeometry(
        PIER.pile.radius,
        PIER.pile.radius,
        pileTop - PIER.pile.bottom,
        PIER.pile.segments,
      );
      place(pile, { position: { x, y: PIER.pile.bottom, z: side * sideZ } });
      timber.add(styled(pile, "timber", PIER.pileColor));
    }
  }
  for (const side of [-1, 1]) {
    const post = cylinderGeometry(
      PIER.bollard.radius,
      PIER.bollard.radius,
      PIER.bollard.height,
      PIER.bollard.segments,
    );
    place(post, {
      position: { x: PIER_LENGTH - PIER.bollard.fromEnd, y: PIER.deckTop, z: side * sideZ },
    });
    timber.add(styled(post, "timber", PIER.pileColor));
  }

  const group = new Group();
  group.name = "pier";
  group.add(
    deck.toMesh("deck", mats.planks, { cast: true, receive: true }),
    timber.toMesh("timber", mats.timber, { cast: true }),
  );
  return group;
}
