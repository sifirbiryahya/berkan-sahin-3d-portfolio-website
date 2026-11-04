import { ExtrudeGeometry, Group, Shape, ShapeGeometry } from "three";

import { BOAT } from "@/config/scenery";
import type { Vec3 } from "@/lib/geometry";

import { paint, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { cylinderGeometry, place } from "@/three/geometry/shapes";
import { trianglesGeometry } from "@/three/geometry/solid";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { block, styled } from "./parts/style";

const QUARTER_TURN = Math.PI / 2;

/** The hull outline: the half outline from the config, mirrored across the centre line. */
function hullShape(): Shape {
  const shape = new Shape();
  const upper = BOAT.outline;
  const [bow, ...rest] = upper;
  if (!bow) throw new Error("Boat outline is empty");
  shape.moveTo(bow.x, bow.z);
  for (const p of rest) shape.lineTo(p.x, p.z);
  for (const p of [...rest].reverse()) shape.lineTo(p.x, -p.z);
  shape.closePath();
  return shape;
}

/** A sail: one triangle in the plane z = 0, drawn from both sides (two faces, a hair apart). */
function sail(corners: readonly [Vec3, Vec3, Vec3], batch: MeshBatch): void {
  const front = { x: 0, y: 0, z: 1 };
  const behind = { x: 0, y: 0, z: -1 };
  for (const [side, reference] of [
    [1, behind],
    [-1, front],
  ] as const) {
    const face = place(trianglesGeometry([corners], reference, "away"), {
      position: { x: 0, y: 0, z: side * BOAT.sailOffset },
    });
    batch.add(paint(face, BOAT.sailColor));
  }
}

/**
 * A small sailing boat, bow towards +x, floating with the waterline at y = 0: a painted hull with
 * a deck ("hull"), mast and boom ("timber") and two white sails ("sails").
 */
export function createSailboat(mats: MaterialSet): Group {
  const { hull, mast, boom, sail: sails } = BOAT;
  const deckY = hull.height - hull.draft;

  const body = new ExtrudeGeometry(hullShape(), { depth: hull.height, bevelEnabled: false });
  body.rotateX(-QUARTER_TURN).translate(0, -hull.draft, 0);
  const deck = new ShapeGeometry(hullShape());
  deck
    .rotateX(-QUARTER_TURN)
    .scale(1 - hull.deckInset, 1, 1 - hull.deckInset)
    .translate(0, deckY + hull.deckLift, 0);
  const hullBatch = new MeshBatch()
    .add(styled(prepare(body), "plaster", hull.color))
    .add(styled(prepare(deck), "plaster", hull.deck));

  const timber = new MeshBatch();
  timber.add(
    styled(
      place(cylinderGeometry(mast.radius, mast.radius, mast.height, mast.segments), {
        position: { x: mast.x, y: deckY, z: 0 },
      }),
      "timber",
      mast.color,
    ),
  );
  timber.add(
    block({
      size: { x: boom.length, y: mast.radius * 2, z: mast.radius * 2 },
      at: { x: mast.x - boom.length / 2, y: deckY + boom.height, z: 0 },
      surface: "timber",
      color: mast.color,
    }),
  );

  const sailBatch = new MeshBatch();
  const mainX = mast.x - mast.radius * 2;
  sail(
    [
      { x: mainX, y: deckY + sails.main.top, z: 0 },
      { x: mainX, y: deckY + boom.height, z: 0 },
      { x: mainX - sails.main.width, y: deckY + boom.height, z: 0 },
    ],
    sailBatch,
  );
  const jibX = mast.x + mast.radius * 2;
  sail(
    [
      { x: jibX, y: deckY + sails.jib.top, z: 0 },
      { x: jibX, y: deckY + sails.jib.bottom, z: 0 },
      { x: jibX + sails.jib.width, y: deckY + boom.height / 2, z: 0 },
    ],
    sailBatch,
  );

  const group = new Group();
  group.name = "sailboat";
  group.add(
    hullBatch.toMesh("hull", mats.plaster, { cast: true }),
    timber.toMesh("timber", mats.timber, { cast: true }),
    sailBatch.toMesh("sails", mats.flat, { cast: true }),
  );
  return group;
}
