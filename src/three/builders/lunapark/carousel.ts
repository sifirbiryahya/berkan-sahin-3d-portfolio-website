import { Color, type BufferGeometry, type Vector3 } from "three";

import { CAROUSEL, HORSE_BOXES } from "@/config/lunapark/carousel";
import { BULB_COLORS } from "@/config/lunapark/decor";
import { LUNAPARK_APRON, LUNAPARK_PATH } from "@/config/lunapark/layout";
import { GROUND_Y } from "@/config/world";
import { FULL_TURN } from "@/lib/geometry";

import { paint, paintBy, prepare } from "@/three/geometry/attributes";
import { coneGeometry, cylinderGeometry, place } from "@/three/geometry/shapes";

import { block } from "../parts/style";
import { isBuilt } from "../park/decor";
import type { LunaparkBatches } from "./batches";
import { beam, bulb, turnedBox } from "./parts";

const HALF = 1 / 2;
const NO_TURN = { x: 0, y: 0, z: 0 } as const;

/** The paved apron round the carousel and the paths of the main walk, flat on the floor. */
export function addPaths(batches: LunaparkBatches): void {
  const { x, z, radiusM, segments, color } = LUNAPARK_APRON;
  const apron = cylinderGeometry(radiusM, radiusM, LUNAPARK_PATH.heightM, segments);
  place(apron, { position: { x, y: GROUND_Y, z } });
  batches.flat.add(paint(apron, color));
  for (const run of LUNAPARK_PATH.runs) {
    const { minX, maxX, minZ, maxZ } = run.box;
    batches.flat.add(
      block({
        size: { x: maxX - minX, y: LUNAPARK_PATH.heightM, z: maxZ - minZ },
        at: {
          x: (minX + maxX) * HALF,
          y: GROUND_Y + LUNAPARK_PATH.heightM * HALF,
          z: (minZ + maxZ) * HALF,
        },
        surface: null,
        color: LUNAPARK_PATH.color,
        omit: ["ny"],
      }),
    );
  }
}

/** The canopy's colours: stripes of cream and red, by the segment of the cone. */
function stripeCanopy(geometry: BufferGeometry): BufferGeometry {
  const { colors, segments } = CAROUSEL.canopy;
  const cream = new Color(colors.cone);
  const red = new Color(colors.hem);
  return paintBy(geometry, (position: Vector3, out: Color) => {
    const around = (Math.atan2(position.x, position.z) + FULL_TURN) % FULL_TURN;
    const segment = Math.floor((around / FULL_TURN) * segments);
    out.copy(segment % 2 === 0 ? cream : red);
  });
}

/**
 * The carousel's turning parts, in the frame of its pivot (the middle of the platform, y 0): the
 * platform with its trim, the hub column, one pole per horse, the striped cone canopy with a rim
 * band, a scalloped hem (not on the low tier) and a finial; and the bulbs round the canopy's rim.
 */
export function addCarousel(batches: LunaparkBatches, foliageScale: number): void {
  const { platformRadiusM, platformHeightM, trimHeightM, platformSegments, canopy, hub, colors } =
    CAROUSEL;
  const base = cylinderGeometry(
    platformRadiusM,
    platformRadiusM,
    platformHeightM - trimHeightM,
    platformSegments,
  );
  batches.carousel.add(paint(base, colors.platform));
  const trim = cylinderGeometry(
    platformRadiusM + CAROUSEL.trimOverhangM,
    platformRadiusM + CAROUSEL.trimOverhangM,
    trimHeightM,
    platformSegments,
  );
  place(trim, { position: { x: 0, y: platformHeightM - trimHeightM, z: 0 } });
  batches.carousel.add(paint(trim, colors.trim));
  const column = cylinderGeometry(hub.radiusM, hub.radiusM, hub.heightM, hub.segments);
  place(column, { position: { x: 0, y: platformHeightM, z: 0 } });
  batches.carousel.add(paint(column, colors.hub));

  // A pole in front of each horse's saddle, from the platform up to the canopy.
  for (let slot = 0; slot < CAROUSEL.horseCount; slot += 1) {
    const around = (slot * FULL_TURN) / CAROUSEL.horseCount;
    // The pole stands a little ahead of the saddle, along the way the horse goes.
    const x = CAROUSEL.ringRadiusM * Math.sin(around) + Math.cos(around) * CAROUSEL.pole.aheadM;
    const z = CAROUSEL.ringRadiusM * Math.cos(around) - Math.sin(around) * CAROUSEL.pole.aheadM;
    batches.carousel.add(
      beam(
        { x, y: platformHeightM, z },
        { x, y: canopy.rimY, z },
        CAROUSEL.pole.beamM,
        CAROUSEL.pole.color,
      ),
    );
  }

  const cone = coneGeometry(canopy.radiusM, canopy.apexY - canopy.rimY, canopy.segments);
  place(cone, { position: { x: 0, y: canopy.rimY, z: 0 } });
  batches.carousel.add(stripeCanopy(prepare(cone)));
  const band = cylinderGeometry(
    canopy.radiusM,
    canopy.radiusM,
    canopy.rimBandM,
    canopy.segments,
    true,
  );
  place(band, { position: { x: 0, y: canopy.rimY - canopy.rimBandM, z: 0 } });
  batches.carousel.add(paint(band, canopy.colors.hem));
  const finial = coneGeometry(canopy.finial.radiusM, canopy.finial.heightM, canopy.finial.segments);
  place(finial, { position: { x: 0, y: canopy.apexY, z: 0 } });
  batches.carousel.add(paint(finial, canopy.colors.apex));
  if (isBuilt(false, foliageScale)) {
    const { count, radiusM, heightM, segments } = canopy.scallops;
    for (let k = 0; k < count; k += 1) {
      const around = (k * FULL_TURN) / count;
      // A cone with its point down: wide at the top, hanging from the band.
      const scallop = cylinderGeometry(radiusM, 0, heightM, segments);
      place(scallop, {
        position: {
          x: Math.sin(around) * (canopy.radiusM - radiusM * HALF),
          y: canopy.rimY - canopy.rimBandM - heightM,
          z: Math.cos(around) * (canopy.radiusM - radiusM * HALF),
        },
      });
      batches.carousel.add(paint(scallop, canopy.colors.hem));
    }
  }
  const { bulbs } = CAROUSEL;
  for (let k = 0; k < bulbs.count; k += 1) {
    const around = (k * FULL_TURN) / bulbs.count;
    batches.carouselBulbs.add(
      bulb(
        {
          x: Math.sin(around) * (canopy.radiusM + bulbs.radiusM),
          y: bulbs.y,
          z: Math.cos(around) * (canopy.radiusM + bulbs.radiusM),
        },
        bulbs.radiusM,
        BULB_COLORS[k % BULB_COLORS.length] ?? BULB_COLORS[0],
      ),
    );
  }
}

/**
 * The horse: one, at its place on the ring (see `HORSE_BOXES`). The instance colour tints the
 * coat; the saddle, the mane and the tail are tinted too, being white-multiplied colours.
 */
export function addHorse(batches: LunaparkBatches): void {
  for (const box of HORSE_BOXES) {
    batches.horse.add(turnedBox(box.size, box.at, box.turn ?? NO_TURN, box.color));
  }
}
