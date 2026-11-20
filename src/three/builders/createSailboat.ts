import { Color, ExtrudeGeometry, Group, Shape, ShapeGeometry, type BufferGeometry } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { SQUARE_MODELS } from "@/config/models";
import { BOAT } from "@/config/scenery";
import type { Vec3 } from "@/lib/geometry";

import { paint, paintBy, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { cylinderGeometry, place } from "@/three/geometry/shapes";
import { trianglesGeometry } from "@/three/geometry/solid";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import { block, styled } from "./parts/style";
import { toFlatColor } from "./parts/toFlatColor";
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
 * a lighter stripe, a deck, a cabin and a bowsprit, mast, boom and spars, a main sail, a top sail
 * and a jib and a flag on the masthead. It is one mesh on the plain `flat` material (one draw
 * call): the hull and the timber are painted with the colours the plaster and timber materials
 * would give them (`toFlatColor`). `palette` picks the colours from `BOAT.palettes`.
 *
 * With the baked ship models (`models`, docs/adr/0021) `palette` picks one of the three models
 * instead (all are scaled to the length of this boat, bow towards +x, waterline at y = 0) and the
 * boat is still one mesh on `flat`; a model that is missing falls back to this procedural boat.
 */
export function createSailboat(mats: MaterialSet, palette = 0, models?: ModelSet): Group {
  const modelId = SQUARE_MODELS.boats[palette % SQUARE_MODELS.boats.length];
  if (modelId && models?.has(modelId)) {
    const modelGroup = new Group();
    modelGroup.name = "sailboat";
    modelGroup.add(
      new MeshBatch().add(models.geometryOf(modelId)).toMesh("boat", mats.flat, { cast: true }),
    );
    return modelGroup;
  }
  const { hull, mast, boom, sail: sails, flag } = BOAT;
  const colors = BOAT.palettes[palette % BOAT.palettes.length] ?? BOAT.palettes[0];
  const deckY = hull.height - hull.draft;
  const plaster = (part: BufferGeometry) => toFlatColor(part, "plaster", mats);
  const timberColor = (part: BufferGeometry) => toFlatColor(part, "timber", mats);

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
  const bodyGeometry = styled(prepare(body), null, colors.hull);
  paintBy(bodyGeometry, (position, out) => out.copy(position.y > stripeFrom ? stripe : base));
  const batch = new MeshBatch()
    .add(plaster(bodyGeometry))
    .add(plaster(styled(prepare(deck), null, hull.deck)));

  const { cabin, bowsprit } = hull;
  batch.add(
    plaster(
      block({
        size: { x: cabin.length, y: cabin.height, z: cabin.width },
        at: { x: cabin.x, y: deckY + cabin.height / 2, z: 0 },
        surface: null,
        color: cabin.color,
        omit: ["ny"],
      }),
    ),
  );
  batch.add(
    plaster(
      block({
        size: {
          x: cabin.length + cabin.roofOverhang,
          y: cabin.roofThickness,
          z: cabin.width + cabin.roofOverhang,
        },
        at: { x: cabin.x, y: deckY + cabin.height + cabin.roofThickness / 2, z: 0 },
        surface: null,
        color: cabin.roof,
        omit: ["ny"],
      }),
    ),
  );

  batch.add(
    timberColor(
      styled(
        place(cylinderGeometry(mast.radius, mast.radius, mast.height, mast.segments), {
          position: { x: mast.x, y: deckY, z: 0 },
        }),
        null,
        mast.color,
      ),
    ),
  );
  batch.add(
    timberColor(
      block({
        size: { x: boom.length, y: mast.radius * 2, z: mast.radius * 2 },
        at: { x: mast.x - boom.length / 2, y: deckY + boom.height, z: 0 },
        surface: null,
        color: mast.color,
      }),
    ),
  );
  const bow = BOAT.outline[0];
  batch.add(
    timberColor(
      styled(
        place(cylinderGeometry(bowsprit.radius, bowsprit.radius, bowsprit.length, mast.segments), {
          position: { x: (bow?.x ?? 0) - bowsprit.setback, y: deckY, z: 0 },
          rotation: {
            x: 0,
            y: 0,
            z: -(QUARTER_TURN - Math.atan2(bowsprit.rise, bowsprit.length)),
          },
        }),
        null,
        bowsprit.color,
      ),
    ),
  );

  const mainX = mast.x - mast.radius * 2;
  sail(
    [
      { x: mainX, y: deckY + sails.main.top, z: 0 },
      { x: mainX, y: deckY + boom.height, z: 0 },
      { x: mainX - sails.main.width, y: deckY + boom.height, z: 0 },
    ],
    colors.sail,
    batch,
  );
  sail(
    [
      { x: mainX, y: deckY + sails.top.top, z: 0 },
      { x: mainX, y: deckY + sails.top.bottom, z: 0 },
      { x: mainX - sails.top.width, y: deckY + sails.top.bottom, z: 0 },
    ],
    colors.sail,
    batch,
  );
  const jibX = mast.x + mast.radius * 2;
  sail(
    [
      { x: jibX, y: deckY + sails.jib.top, z: 0 },
      { x: jibX, y: deckY + sails.jib.bottom, z: 0 },
      { x: jibX + sails.jib.width, y: deckY + boom.height / 2, z: 0 },
    ],
    colors.sail,
    batch,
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
    batch.add(part);
  }

  const group = new Group();
  group.name = "sailboat";
  group.add(batch.toMesh("boat", mats.flat, { cast: true }));
  return group;
}
