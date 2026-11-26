import { Color, type BufferGeometry, type Vector3 } from "three";

import { CAROUSEL, HORSE_BOXES, carouselBulbCounts } from "@/config/lunapark/carousel";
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
  // A thin brass ring on the platform's edge, over the trim.
  const { edgeRing, rimRing, collar } = CAROUSEL.trim;
  const edge = cylinderGeometry(
    platformRadiusM + CAROUSEL.trimOverhangM + edgeRing.overM,
    platformRadiusM + CAROUSEL.trimOverhangM + edgeRing.overM,
    edgeRing.heightM,
    platformSegments,
  );
  place(edge, { position: { x: 0, y: platformHeightM, z: 0 } });
  batches.carouselMetal.add(paint(edge, canopy.colors.apex));
  // The chrome hub column with a brass collar at its foot and another under the canopy.
  const column = cylinderGeometry(hub.radiusM, hub.radiusM, hub.heightM, hub.segments);
  place(column, { position: { x: 0, y: platformHeightM, z: 0 } });
  batches.carouselMetal.add(paint(column, colors.hub));
  for (const y of [
    platformHeightM + collar.footM,
    platformHeightM + hub.heightM - collar.heightM,
  ]) {
    const ring = cylinderGeometry(
      hub.radiusM + collar.radiusOverM,
      hub.radiusM + collar.radiusOverM,
      collar.heightM,
      hub.segments,
    );
    place(ring, { position: { x: 0, y, z: 0 } });
    batches.carouselMetal.add(paint(ring, canopy.colors.apex));
  }

  // A pole in front of each horse's saddle, from the platform up to the canopy.
  for (let slot = 0; slot < CAROUSEL.horseCount; slot += 1) {
    const around = (slot * FULL_TURN) / CAROUSEL.horseCount;
    // The pole stands a little ahead of the saddle, along the way the horse goes.
    const x = CAROUSEL.ringRadiusM * Math.sin(around) + Math.cos(around) * CAROUSEL.pole.aheadM;
    const z = CAROUSEL.ringRadiusM * Math.cos(around) - Math.sin(around) * CAROUSEL.pole.aheadM;
    batches.carouselMetal.add(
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
  // A brass ring round the canopy's rim, over the band, and the brass finial on the apex.
  const rim = cylinderGeometry(
    canopy.radiusM + rimRing.overM,
    canopy.radiusM + rimRing.overM,
    rimRing.heightM,
    canopy.segments,
  );
  place(rim, { position: { x: 0, y: canopy.rimY - rimRing.heightM, z: 0 } });
  batches.carouselMetal.add(paint(rim, canopy.colors.apex));
  const finial = coneGeometry(canopy.finial.radiusM, canopy.finial.heightM, canopy.finial.segments);
  place(finial, { position: { x: 0, y: canopy.apexY, z: 0 } });
  batches.carouselMetal.add(paint(finial, canopy.colors.apex));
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
  addCarouselBulbs(batches, foliageScale);
}

/**
 * The canopy's bulbs, all in the carousel's one bulb mesh (`carouselBulbCounts`): a ring round the
 * rim, one at the tip of each scallop and a string up each seam of the cone.
 */
function addCarouselBulbs(batches: LunaparkBatches, foliageScale: number): void {
  const { bulbs, canopy } = CAROUSEL;
  const counts = carouselBulbCounts(foliageScale);
  const colorOf = (index: number) => BULB_COLORS[index % BULB_COLORS.length] ?? BULB_COLORS[0];
  for (let k = 0; k < counts.rim; k += 1) {
    const around = (k * FULL_TURN) / counts.rim;
    batches.carouselBulbs.add(
      bulb(
        {
          x: Math.sin(around) * (canopy.radiusM + bulbs.radiusM),
          y: bulbs.y,
          z: Math.cos(around) * (canopy.radiusM + bulbs.radiusM),
        },
        bulbs.radiusM,
        colorOf(k),
      ),
    );
  }
  // The tips of the scallops hang under the band: a bulb on each.
  for (let k = 0; k < counts.tips; k += 1) {
    const around = (k * FULL_TURN) / canopy.scallops.count;
    const reach = canopy.radiusM - canopy.scallops.radiusM * HALF;
    batches.carouselBulbs.add(
      bulb(
        {
          x: Math.sin(around) * reach,
          y: canopy.rimY - canopy.rimBandM - canopy.scallops.heightM,
          z: Math.cos(around) * reach,
        },
        bulbs.seamRadiusM,
        colorOf(k + 1),
      ),
    );
  }
  // Up each seam of the cone, from near the rim to near the apex, just outside the cone's surface.
  const rise = canopy.apexY - canopy.rimY;
  for (let seam = 0; seam < counts.seams; seam += 1) {
    const around = (seam * FULL_TURN) / counts.seams;
    for (let j = 0; j < counts.perSeam; j += 1) {
      const t =
        counts.perSeam === 1
          ? bulbs.seamToShare
          : bulbs.seamFromShare +
            ((bulbs.seamToShare - bulbs.seamFromShare) * j) / (counts.perSeam - 1);
      const radius = canopy.radiusM * (1 - t) + bulbs.seamRadiusM;
      batches.carouselBulbs.add(
        bulb(
          {
            x: Math.sin(around) * radius,
            y: canopy.rimY + rise * t + bulbs.seamRadiusM,
            z: Math.cos(around) * radius,
          },
          bulbs.seamRadiusM,
          colorOf(seam + j),
        ),
      );
    }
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
