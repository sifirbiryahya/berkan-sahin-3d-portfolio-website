import { ExtrudeGeometry, Group, Shape, ShapeGeometry, type BufferGeometry } from "three";

import { DISTRICT_MODELS } from "@/config/models";
import { MOTOR_BOAT, PIER_BOAT } from "@/config/pier/boat";
import { degToRad } from "@/lib/geometry";

import { prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { boxGeometry, place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import { block, styled } from "./parts/style";

const QUARTER_TURN = Math.PI / 2;
const HALF = 1 / 2;

/** The hull outline seen from above: the half outline of the config, mirrored across the centre line (bow towards +z). */
function hullShape(): Shape {
  const shape = new Shape();
  const [bow, ...rest] = MOTOR_BOAT.outline;
  if (!bow) throw new Error("Motor boat outline is empty");
  // The shape's y becomes -z when it is laid down, so `along` goes in negated.
  shape.moveTo(bow.across, -bow.along);
  for (const point of rest) shape.lineTo(point.across, -point.along);
  for (const point of [...rest].reverse()) shape.lineTo(-point.across, -point.along);
  shape.closePath();
  return shape;
}

/** A band of the hull between two heights over the waterline, in one colour. */
function hullBand(from: number, to: number, color: string): BufferGeometry {
  const body = new ExtrudeGeometry(hullShape(), { depth: to - from, bevelEnabled: false });
  body.rotateX(-QUARTER_TURN).translate(0, from, 0);
  return styled(prepare(body), null, color);
}

/** A box tilted about the x axis (the windscreen leans back). */
function tiltedBlock(
  size: { x: number; y: number; z: number },
  at: { x: number; y: number; z: number },
  tiltRad: number,
  color: string,
): BufferGeometry {
  return styled(
    place(boxGeometry(size), { rotation: { x: tiltRad, y: 0, z: 0 }, position: at }),
    null,
    color,
  );
}

/**
 * The motor boat (stage 12E): a small runabout of about 4.2 by 1.7 m, bow towards +z, floating with
 * the waterline at y = 0 and its middle at the origin. A painted hull (dark below the waterline, a
 * red stripe at the gunwale), a teak deck, a console with a tilted windscreen and a wheel, the
 * driver's bench and an outboard motor on the transom. Everything is one mesh on the plain `flat`
 * material (one draw call), painted with vertex colours. The group is the pivot the driver moves
 * and tilts (`PIER_BOAT.pivot`); the boat moves, so it casts no shadow.
 *
 * With the baked Watercraft Pack speed boat (`models`, docs/adr/0021) the boat is that model, scaled
 * to the same hull (4.2 by 1.7 m, bow towards +z, the waterline at y = 0) on the same pivot and mesh;
 * the simulation, the seat and the click volume do not change. The procedural boat is the fallback.
 */
export function createBoat(mats: MaterialSet, models?: ModelSet): Group {
  if (models?.has(DISTRICT_MODELS.pier.boat)) {
    const group = new Group();
    group.name = PIER_BOAT.pivot;
    const batch = new MeshBatch().add(models.geometryOf(DISTRICT_MODELS.pier.boat));
    group.add(batch.toMesh(PIER_BOAT.mesh, mats.flat, { cast: false, receive: false }));
    return group;
  }
  const { hull, seat, motor } = MOTOR_BOAT;
  const helm = MOTOR_BOAT.console;
  const deckY = hull.height - hull.draft;
  const batch = new MeshBatch();

  batch.add(hullBand(-hull.draft, 0, hull.colors.below));
  batch.add(hullBand(0, deckY - hull.stripeHeightM, hull.colors.sides));
  batch.add(hullBand(deckY - hull.stripeHeightM, deckY, hull.colors.stripe));

  const deck = new ShapeGeometry(hullShape());
  deck
    .rotateX(-QUARTER_TURN)
    .scale(1 - hull.deckInset, 1, 1 - hull.deckInset)
    .translate(0, deckY + hull.deckLift, 0);
  batch.add(styled(prepare(deck), null, hull.deck));

  // The console: a body, its dark top, a windscreen leaning back from its forward edge and the wheel.
  const bodyHeight = helm.size.height;
  const topThickness = helm.wheel.thickness;
  batch.add(
    block({
      size: { x: helm.size.across, y: bodyHeight, z: helm.size.along },
      at: { x: 0, y: deckY + bodyHeight * HALF, z: helm.along },
      surface: null,
      color: helm.color,
      omit: ["ny"],
    }),
  );
  batch.add(
    block({
      size: { x: helm.size.across, y: topThickness, z: helm.size.along },
      at: { x: 0, y: deckY + bodyHeight + topThickness * HALF, z: helm.along },
      surface: null,
      color: helm.top,
      omit: ["ny"],
    }),
  );
  const { screen } = helm;
  const tilt = degToRad(screen.tiltDeg);
  batch.add(
    tiltedBlock(
      { x: screen.across, y: screen.height, z: screen.thickness },
      {
        x: 0,
        y: deckY + bodyHeight + topThickness + screen.height * HALF * Math.cos(tilt),
        z: helm.along + helm.size.along * HALF,
      },
      -tilt,
      screen.color,
    ),
  );
  batch.add(
    block({
      size: { x: helm.wheel.size, y: topThickness, z: helm.wheel.size },
      at: {
        x: 0,
        y: deckY + bodyHeight + topThickness * helm.wheel.lift,
        z: helm.along - helm.size.along * HALF + helm.wheel.size,
      },
      surface: null,
      color: helm.wheel.color,
    }),
  );

  // The driver's bench: a cushion from the deck up to the seat's top, and a back behind it.
  const cushionHeight = seat.topM - deckY;
  batch.add(
    block({
      size: { x: seat.across, y: cushionHeight, z: seat.depth },
      at: { x: 0, y: deckY + cushionHeight * HALF, z: seat.along },
      surface: null,
      color: seat.cushion,
      omit: ["ny"],
    }),
  );
  batch.add(
    block({
      size: { x: seat.across, y: seat.backHeight, z: seat.backThickness },
      at: {
        x: 0,
        y: seat.topM + seat.backHeight * HALF,
        z: seat.along - seat.depth * HALF - seat.backThickness * HALF,
      },
      surface: null,
      color: seat.back,
    }),
  );

  // The outboard: a leg on the transom with a coloured cowl on top.
  batch.add(
    block({
      size: { x: motor.size.across, y: motor.size.height, z: motor.size.along },
      at: { x: 0, y: motor.top - motor.size.height * HALF, z: motor.along },
      surface: null,
      color: motor.color,
    }),
  );
  batch.add(
    block({
      size: {
        x: motor.size.across * motor.cowl.growth,
        y: motor.cowl.height,
        z: motor.size.along * motor.cowl.growth,
      },
      at: { x: 0, y: motor.top + motor.cowl.height * HALF, z: motor.along },
      surface: null,
      color: motor.cowl.color,
    }),
  );

  const group = new Group();
  group.name = PIER_BOAT.pivot;
  // The moving boat is not in the static shadow map (it would be drawn where it was moored).
  group.add(batch.toMesh(PIER_BOAT.mesh, mats.flat, { cast: false, receive: false }));
  return group;
}
