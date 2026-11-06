import { Color, ExtrudeGeometry, Group, Shape, ShapeGeometry } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { BOAT } from "@/config/scenery";
import type { Vec3 } from "@/lib/geometry";

import { paint, paintBy, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { cylinderGeometry, place } from "@/three/geometry/shapes";
import { trianglesGeometry } from "@/three/geometry/solid";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { block, styled } from "./parts/style";
import { flagClothParts } from "./parts/waveFlag";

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
function sail(corners: readonly [Vec3, Vec3, Vec3], color: string, batch: MeshBatch): void {
  const front = { x: 0, y: 0, z: 1 };
  const behind = { x: 0, y: 0, z: -1 };
  for (const [side, reference] of [
    [1, behind],
    [-1, front],
  ] as const) {
    const face = place(trianglesGeometry([corners], reference, "away"), {
      position: { x: 0, y: 0, z: side * BOAT.sailOffset },
    });
    batch.add(paint(face, color));
  }
}

/**
 * A small sailing boat, bow towards +x, floating with the waterline at y = 0: a painted hull with
 * a lighter stripe, a deck, a cabin and a bowsprit ("hull"), mast, boom and spars ("timber"), a
 * main sail, a top sail and a jib ("sails") and a flag on the masthead. `palette` picks the
 * colours from `BOAT.palettes`.
 */
export function createSailboat(mats: MaterialSet, palette = 0): Group {
  const { hull, mast, boom, sail: sails, flag } = BOAT;
  const colors = BOAT.palettes[palette % BOAT.palettes.length] ?? BOAT.palettes[0];
  const deckY = hull.height - hull.draft;

  const body = new ExtrudeGeometry(hullShape(), { depth: hull.height, bevelEnabled: false });
  body.rotateX(-QUARTER_TURN).translate(0, -hull.draft, 0);
  const deck = new ShapeGeometry(hullShape());
  deck
    .rotateX(-QUARTER_TURN)
    .scale(1 - hull.deckInset, 1, 1 - hull.deckInset)
    .translate(0, deckY + hull.deckLift, 0);

  // The top strip of the hull is lighter: painted by height on the same geometry.
  const stripeFrom = deckY - hull.height * hull.stripe.height;
  const base = new Color(colors.hull);
  const stripe = new Color(colors.hull).lerp(new Color(BUILDER_COLORS.white), hull.stripe.lighten);
  const bodyGeometry = styled(prepare(body), "plaster", colors.hull);
  paintBy(bodyGeometry, (position, out) => out.copy(position.y > stripeFrom ? stripe : base));
  const hullBatch = new MeshBatch()
    .add(bodyGeometry)
    .add(styled(prepare(deck), "plaster", hull.deck));

  const { cabin, bowsprit } = hull;
  hullBatch.add(
    block({
      size: { x: cabin.length, y: cabin.height, z: cabin.width },
      at: { x: cabin.x, y: deckY + cabin.height / 2, z: 0 },
      surface: "plaster",
      color: cabin.color,
      omit: ["ny"],
    }),
  );
  hullBatch.add(
    block({
      size: {
        x: cabin.length + cabin.roofOverhang,
        y: cabin.roofThickness,
        z: cabin.width + cabin.roofOverhang,
      },
      at: { x: cabin.x, y: deckY + cabin.height + cabin.roofThickness / 2, z: 0 },
      surface: "plaster",
      color: cabin.roof,
      omit: ["ny"],
    }),
  );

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
  const bow = BOAT.outline[0];
  timber.add(
    styled(
      place(cylinderGeometry(bowsprit.radius, bowsprit.radius, bowsprit.length, mast.segments), {
        position: { x: (bow?.x ?? 0) - bowsprit.setback, y: deckY, z: 0 },
        rotation: { x: 0, y: 0, z: -(QUARTER_TURN - Math.atan2(bowsprit.rise, bowsprit.length)) },
      }),
      "timber",
      bowsprit.color,
    ),
  );

  const sailBatch = new MeshBatch();
  const mainX = mast.x - mast.radius * 2;
  sail(
    [
      { x: mainX, y: deckY + sails.main.top, z: 0 },
      { x: mainX, y: deckY + boom.height, z: 0 },
      { x: mainX - sails.main.width, y: deckY + boom.height, z: 0 },
    ],
    colors.sail,
    sailBatch,
  );
  sail(
    [
      { x: mainX, y: deckY + sails.top.top, z: 0 },
      { x: mainX, y: deckY + sails.top.bottom, z: 0 },
      { x: mainX - sails.top.width, y: deckY + sails.top.bottom, z: 0 },
    ],
    colors.sail,
    sailBatch,
  );
  const jibX = mast.x + mast.radius * 2;
  sail(
    [
      { x: jibX, y: deckY + sails.jib.top, z: 0 },
      { x: jibX, y: deckY + sails.jib.bottom, z: 0 },
      { x: jibX + sails.jib.width, y: deckY + boom.height / 2, z: 0 },
    ],
    colors.sail,
    sailBatch,
  );
  // The flag flies from the masthead, backwards (towards the stern, -x).
  for (const part of flagClothParts({
    width: flag.width,
    height: flag.height,
    segments: flag.segments,
    color: colors.flag,
    amplitude: flag.wave,
    phase: 0,
    at: { x: mast.x, y: deckY + mast.height - flag.belowTop, z: 0 },
    yaw: Math.PI,
  })) {
    sailBatch.add(part);
  }

  const group = new Group();
  group.name = "sailboat";
  group.add(
    hullBatch.toMesh("hull", mats.plaster, { cast: true }),
    timber.toMesh("timber", mats.timber, { cast: true }),
    sailBatch.toMesh("sails", mats.flat, { cast: true }),
  );
  return group;
}
