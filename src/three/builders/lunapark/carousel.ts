import { Color, type BufferGeometry, type Vector3 } from "three";

import { CAROUSEL, HORSE_BOXES, carouselBulbCounts, horseRingM } from "@/config/lunapark/carousel";
import { BULB_COLORS } from "@/config/lunapark/decor";
import { LUNAPARK_PATH } from "@/config/lunapark/paths";
import { FAIR_MODELS } from "@/config/models";
import { GROUND_Y } from "@/config/world";
import { FULL_TURN, degToRad } from "@/lib/geometry";

import { paint, paintBy } from "@/three/geometry/attributes";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { coneGeometry, cylinderGeometry, place } from "@/three/geometry/shapes";
import type { ModelSet } from "@/three/models/modelSet";

import { block } from "../parts/style";
import { isBuilt } from "../park/decor";
import type { LunaparkBatches } from "./batches";
import { createModelBatches, addFairModel, fairModelReady } from "./fairModels";
import { beam, bulb, turnedBox } from "./parts";

const HALF = 1 / 2;
const NO_TURN = { x: 0, y: 0, z: 0 } as const;
const AT_PIVOT = instanceMatrix({ x: 0, y: 0, z: 0 });

/** The kerbs along the paths (the paths themselves are patches of the district's floor). */
export function addKerbs(batches: LunaparkBatches): void {
  const { widthM, heightM, color } = LUNAPARK_PATH.kerb;
  for (const run of LUNAPARK_PATH.runs) {
    const { minX, maxX, minZ, maxZ } = run.box;
    const alongX = run.along === "x";
    for (const side of [-1, 1]) {
      batches.flat.add(
        block({
          size: {
            x: alongX ? maxX - minX : widthM,
            y: heightM,
            z: alongX ? widthM : maxZ - minZ,
          },
          at: {
            x: (minX + maxX) * HALF + (alongX ? 0 : side * (maxX - minX) * HALF),
            y: GROUND_Y + heightM * HALF,
            z: (minZ + maxZ) * HALF + (alongX ? side * (maxZ - minZ) * HALF : 0),
          },
          surface: null,
          color,
          omit: ["ny"],
        }),
      );
    }
  }
}

/**
 * The carousel's garden, standing (world coordinates): the model, or a low green ring with the same
 * opening to the south.
 */
export function addGarden(batches: LunaparkBatches, models?: ModelSet): void {
  const { center, garden } = CAROUSEL;
  const at = instanceMatrix({ x: center.x, y: GROUND_Y, z: center.z });
  if (addFairModel(batches, models, FAIR_MODELS.carousel.garden, at)) return;
  const opening = degToRad(garden.openingDeg);
  const middleM = (garden.innerM + garden.outerM) * HALF;
  const step = (FULL_TURN - opening * 2) / garden.standIn.blocks;
  for (let k = 0; k < garden.standIn.blocks; k += 1) {
    const angle = opening + (k + HALF) * step;
    batches.flat.add(
      turnedBox(
        { x: middleM * step, y: garden.standIn.heightM, z: garden.outerM - garden.innerM },
        {
          x: center.x + middleM * Math.sin(angle),
          y: GROUND_Y + garden.standIn.heightM * HALF,
          z: center.z + middleM * Math.cos(angle),
        },
        { x: 0, y: angle, z: 0 },
        garden.standIn.color,
      ),
    );
  }
}

/** The rope on brass posts in front of the kiosk in the garden's north. */
export function addKioskQueue(batches: LunaparkBatches): void {
  const { center, garden } = CAROUSEL;
  const { width, fromM, toM, postM, postHeightM, rope, colors } = garden.queue;
  const middleX = center.x + garden.kiosk.x;
  const [west, east] = [middleX - width * HALF, middleX + width * HALF];
  const [back, front] = [center.z - fromM, center.z - toM];
  // From the garden's edge round the front and back to it.
  const posts = [
    { x: west, z: back },
    { x: west, z: front },
    { x: middleX, z: front },
    { x: east, z: front },
    { x: east, z: back },
  ];
  posts.forEach((post, index) => {
    const foot = { ...post, y: GROUND_Y };
    batches.flat.add(beam(foot, { ...post, y: GROUND_Y + postHeightM }, postM, colors.post));
    const next = posts[index + 1];
    if (!next) return;
    const lowest = {
      x: (post.x + next.x) * HALF,
      y: GROUND_Y + rope.y - rope.sagM,
      z: (post.z + next.z) * HALF,
    };
    for (const end of [post, next]) {
      const top = { ...end, y: GROUND_Y + rope.y };
      batches.flat.add(beam(top, lowest, rope.thicknessM, colors.rope));
    }
  });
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
 * model of its platform and canopy, or, without it, a platform with its trim, the hub column, one
 * pole per horse, a striped canopy with a rim band, a scalloped hem (not on the low tier) and a
 * finial; and the bulbs of the canopy.
 */
export function addCarousel(
  batches: LunaparkBatches,
  foliageScale: number,
  models?: ModelSet,
): void {
  if (!addFairModel(batches.carousel, models, FAIR_MODELS.carousel.top, AT_PIVOT)) {
    addPlainCarousel(batches, foliageScale);
  }
  addCarouselBulbs(batches, foliageScale);
}

function addPlainCarousel(batches: LunaparkBatches, foliageScale: number): void {
  const { platformRadiusM, platformHeightM, trimHeightM, platformSegments, canopy, hub, colors } =
    CAROUSEL;
  const base = cylinderGeometry(
    platformRadiusM,
    platformRadiusM,
    platformHeightM - trimHeightM,
    platformSegments,
  );
  batches.carousel.flat.add(paint(base, colors.platform));
  const trim = cylinderGeometry(
    platformRadiusM + CAROUSEL.trimOverhangM,
    platformRadiusM + CAROUSEL.trimOverhangM,
    trimHeightM,
    platformSegments,
  );
  place(trim, { position: { x: 0, y: platformHeightM - trimHeightM, z: 0 } });
  batches.carousel.flat.add(paint(trim, colors.trim));
  // A thin brass ring on the platform's edge, over the trim.
  const { edgeRing, rimRing, collar } = CAROUSEL.trim;
  const edge = cylinderGeometry(
    platformRadiusM + CAROUSEL.trimOverhangM + edgeRing.overM,
    platformRadiusM + CAROUSEL.trimOverhangM + edgeRing.overM,
    edgeRing.heightM,
    platformSegments,
  );
  place(edge, { position: { x: 0, y: platformHeightM, z: 0 } });
  batches.carousel.metal.add(paint(edge, canopy.colors.apex));
  // The chrome hub column with a brass collar at its foot and another under the canopy.
  const column = cylinderGeometry(hub.radiusM, hub.radiusM, hub.heightM, hub.segments);
  place(column, { position: { x: 0, y: platformHeightM, z: 0 } });
  batches.carousel.metal.add(paint(column, colors.hub));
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
    batches.carousel.metal.add(paint(ring, canopy.colors.apex));
  }

  const [eaves] = canopy.profile;
  const peak = canopy.profile[canopy.profile.length - 1] ?? eaves;
  // A pole through each horse, from the platform up to the canopy.
  for (let slot = 0; slot < CAROUSEL.horseCount; slot += 1) {
    const around = (slot * FULL_TURN) / CAROUSEL.horseCount;
    const x = horseRingM(slot) * Math.sin(around);
    const z = horseRingM(slot) * Math.cos(around);
    batches.carousel.metal.add(
      beam(
        { x, y: platformHeightM, z },
        { x, y: eaves.y, z },
        CAROUSEL.pole.beamM,
        CAROUSEL.pole.color,
      ),
    );
  }

  // The canopy's side, ring by ring from the rim up to the finial.
  canopy.profile.forEach((ring, index) => {
    const next = canopy.profile[index + 1];
    if (!next) return;
    const slope = cylinderGeometry(
      next.radiusM,
      ring.radiusM,
      next.y - ring.y,
      canopy.segments,
      true,
    );
    place(slope, { position: { x: 0, y: ring.y, z: 0 } });
    batches.carousel.flat.add(stripeCanopy(slope));
  });
  const band = cylinderGeometry(
    eaves.radiusM,
    eaves.radiusM,
    canopy.rimBandM,
    canopy.segments,
    true,
  );
  place(band, { position: { x: 0, y: eaves.y - canopy.rimBandM, z: 0 } });
  batches.carousel.flat.add(paint(band, canopy.colors.hem));
  // A brass ring round the canopy's rim, over the band, and the brass finial on the apex.
  const rim = cylinderGeometry(
    eaves.radiusM + rimRing.overM,
    eaves.radiusM + rimRing.overM,
    rimRing.heightM,
    canopy.segments,
  );
  place(rim, { position: { x: 0, y: eaves.y - rimRing.heightM, z: 0 } });
  batches.carousel.metal.add(paint(rim, canopy.colors.apex));
  const finial = coneGeometry(canopy.finial.radiusM, canopy.finial.heightM, canopy.finial.segments);
  place(finial, { position: { x: 0, y: peak.y, z: 0 } });
  batches.carousel.metal.add(paint(finial, canopy.colors.apex));
  if (isBuilt(false, foliageScale)) {
    const { count, radiusM, heightM, segments } = canopy.scallops;
    for (let k = 0; k < count; k += 1) {
      const around = (k * FULL_TURN) / count;
      // A cone with its point down: wide at the top, hanging from the band.
      const scallop = cylinderGeometry(radiusM, 0, heightM, segments);
      place(scallop, {
        position: {
          x: Math.sin(around) * (eaves.radiusM - radiusM * HALF),
          y: eaves.y - canopy.rimBandM - heightM,
          z: Math.cos(around) * (eaves.radiusM - radiusM * HALF),
        },
      });
      batches.carousel.flat.add(paint(scallop, canopy.colors.hem));
    }
  }
}

/**
 * The canopy's bulbs, all in the carousel's one bulb mesh (`carouselBulbCounts`): a ring round the
 * rim and a string up each of its seams, along the canopy's side.
 */
function addCarouselBulbs(batches: LunaparkBatches, foliageScale: number): void {
  const { bulbs, canopy } = CAROUSEL;
  const counts = carouselBulbCounts(foliageScale);
  const add = (around: number, radius: number, y: number, size: number, index: number) => {
    const at = { x: Math.sin(around) * radius, y, z: Math.cos(around) * radius };
    const color = BULB_COLORS[index % BULB_COLORS.length] ?? BULB_COLORS[0];
    batches.carousel.bulbs.add(bulb(at, size, color));
  };
  for (let k = 0; k < counts.rim; k += 1) {
    add((k * FULL_TURN) / counts.rim, bulbs.rimM, bulbs.y, bulbs.radiusM, k);
  }
  for (let seam = 0; seam < counts.seams; seam += 1) {
    const around = (seam * FULL_TURN) / counts.seams;
    canopy.profile.slice(1, -1).forEach((ring, index) => {
      add(around, ring.radiusM + bulbs.seamRadiusM, ring.y, bulbs.seamRadiusM, seam + index);
    });
  }
}

/** The kinds of horse: one model for each ring, or the one horse of boxes for all. */
export function addHorses(batches: LunaparkBatches, models?: ModelSet): void {
  const ids = FAIR_MODELS.carousel.horses;
  if (ids.every((id) => fairModelReady(models, id))) {
    for (const id of ids) {
      const horse = createModelBatches();
      addFairModel(horse, models, id, AT_PIVOT);
      batches.horses.push(horse);
    }
    return;
  }
  const horse = createModelBatches();
  // Each horse of boxes gets its own coat: the instance colour tints the white parts.
  for (const box of HORSE_BOXES) {
    horse.flat.add(turnedBox(box.size, box.at, box.turn ?? NO_TURN, box.color));
  }
  batches.horses.push(horse);
}
