import type { BufferGeometry } from "three";

import {
  BASE_PLATE,
  GYM_FINISH,
  HOLE_ROW,
  HOOK_DETAIL,
  OLYMPIC_BAR,
  PAD_DETAIL,
  PLATE,
  type GymDetail,
} from "@/config/gym";
import type { Vec3 } from "@/lib/geometry";

import type { ItemSink } from "./batches";
import { EPSILON, decal, frustum, paintedBox, revolve, type ProfilePoint } from "./kit";

const HALF = 1 / 2;
const SIDES = [-1, 1] as const;

/** A post: where it stands, how thick (square) and tall, from which height up, and its colour. */
export interface PostSpec {
  x: number;
  z: number;
  size: number;
  height: number;
  /** The height of its foot (the floor, or the top of a platform). */
  bottom?: number;
  color: string;
}

/** A square bolt head standing on a surface at `at`, pointing up (five faces: it is bolted down). */
function boltHead(at: Vec3): BufferGeometry {
  const { sizeM, heightM } = BASE_PLATE.bolt;
  return paintedBox(
    { x: sizeM, y: heightM, z: sizeM },
    { x: at.x, y: at.y + heightM * HALF, z: at.z },
    BASE_PLATE.boltColor,
    ["ny"],
  );
}

/**
 * A welded box-section post on a base plate: the post, the plate under it, a weld bead round its
 * foot and four bolts (the bolts and the bead only on the detailed tier). The plate and bolts are
 * what makes a frame look bolted to the floor rather than stuck in it.
 */
export function addPost(sink: ItemSink, spec: PostSpec, detail: GymDetail): void {
  const { x, z, size, height, color } = spec;
  const bottom = spec.bottom ?? 0;
  const plate = size * BASE_PLATE.sizeRatio;
  const plateTop = bottom + BASE_PLATE.thicknessM;
  sink.paint(
    paintedBox(
      { x: plate, y: BASE_PLATE.thicknessM, z: plate },
      { x, y: bottom + BASE_PLATE.thicknessM * HALF, z },
      BASE_PLATE.color,
      ["ny"],
    ),
  );
  sink.paint(
    paintedBox(
      { x: size, y: height - BASE_PLATE.thicknessM, z: size },
      { x, y: plateTop + (height - BASE_PLATE.thicknessM) * HALF, z },
      color,
      ["ny"],
    ),
  );
  if (!detail.small) return;
  const { weld } = BASE_PLATE;
  sink.paint(
    paintedBox(
      { x: size + weld.growM * 2, y: weld.heightM, z: size + weld.growM * 2 },
      { x, y: plateTop + weld.heightM * HALF, z },
      BASE_PLATE.color,
      ["ny", "py"],
    ),
  );
  const reach = (plate + size) * HALF * HALF;
  for (const sx of SIDES) {
    for (const sz of SIDES) {
      sink.metal(boltHead({ x: x + sx * reach, y: plateTop, z: z + sz * reach }));
    }
  }
}

/** A column of numbered holes on the +z face of an upright (dark patches, two triangles each). */
export function addHoleRow(
  sink: ItemSink,
  at: { x: number; faceZ: number; bottom?: number },
  height: number,
  detail: GymDetail,
): void {
  if (!detail.small) return;
  const from = (at.bottom ?? 0) + HOLE_ROW.fromM;
  const to = (at.bottom ?? 0) + height - HOLE_ROW.toMarginM;
  for (let y = from; y <= to + EPSILON; y += HOLE_ROW.pitchM) {
    sink.paint(
      decal(
        { x: HOLE_ROW.sizeM, y: HOLE_ROW.sizeM, z: HOLE_ROW.depthM },
        { x: at.x, y, z: at.faceZ + HOLE_ROW.depthM * HALF },
        HOLE_ROW.color,
        "pz",
      ),
    );
  }
}

/**
 * A J-hook on the +z face of an upright: a back plate, an arm reaching forward under the bar and a
 * lip that stops it rolling off, with a strip of red rubber where the bar rests. The bar's middle is
 * at (`y`, `barZ`), its radius `barRadius`.
 */
export function addJHook(
  sink: ItemSink,
  at: { x: number; faceZ: number; barY: number; barZ: number; barRadius: number; width: number },
): void {
  const h = HOOK_DETAIL;
  const armTop = at.barY - at.barRadius;
  const armY = armTop - h.armThicknessM * HALF;
  const lipZ = at.barZ + at.barRadius + h.lipThicknessM * HALF;
  const armEnd = lipZ + h.lipThicknessM * HALF;
  sink.metal(
    paintedBox(
      { x: at.width, y: h.plateHeightM, z: h.plateThicknessM },
      {
        x: at.x,
        y: armY + h.plateHeightM * HALF - h.armThicknessM * HALF,
        z: at.faceZ + h.plateThicknessM * HALF,
      },
      h.color,
    ),
  );
  const armLength = armEnd - at.faceZ;
  sink.metal(
    paintedBox(
      { x: at.width, y: h.armThicknessM, z: armLength },
      { x: at.x, y: armY, z: at.faceZ + armLength * HALF },
      h.color,
    ),
  );
  sink.metal(
    paintedBox(
      { x: at.width, y: h.lipHeightM, z: h.lipThicknessM },
      { x: at.x, y: armTop + h.lipHeightM * HALF, z: lipZ },
      h.color,
    ),
  );
  sink.paint(
    paintedBox(
      { x: at.width * h.linerWidthShare, y: h.linerThicknessM, z: at.barRadius * 2 + h.linerOverM },
      { x: at.x, y: armTop + h.linerThicknessM * HALF, z: at.barZ },
      h.linerColor,
    ),
  );
}

/** A safety arm: a round orange tube along z, from an upright's face forward, with a rubber end. */
export function addSafetyArm(
  sink: ItemSink,
  at: { x: number; y: number; fromZ: number; toZ: number },
  detail: GymDetail,
): void {
  const h = HOOK_DETAIL;
  const length = Math.abs(at.toZ - at.fromZ);
  sink.paint(
    revolve({
      profile: [
        { r: 0, y: 0 },
        { r: h.safetyRadiusM, y: 0 },
        { r: h.safetyRadiusM, y: length },
        { r: 0, y: length },
      ],
      sides: detail.thinSides,
      color: h.safetyColor,
      axis: "z",
      direction: at.toZ >= at.fromZ ? 1 : -1,
      at: { x: at.x, y: at.y, z: at.fromZ },
    }),
  );
}

/** The padded parts of a bench (cushion, seam, board), their bottom centre at the origin. */
export function paddedSlab(
  width: number,
  length: number,
  thickness: number,
  color: string,
  detail: GymDetail,
): BufferGeometry[] {
  const lower = thickness * PAD_DETAIL.lowerShare;
  const upper = thickness - lower;
  const parts: BufferGeometry[] = [
    paintedBox({ x: width, y: lower, z: length }, { x: 0, y: lower * HALF, z: 0 }, color, ["ny"]),
    frustum({
      bottom: { w: width, l: length },
      top: { w: width - PAD_DETAIL.bevelM * 2, l: length - PAD_DETAIL.bevelM * 2 },
      height: upper,
      at: { x: 0, y: lower, z: 0 },
      color,
    }),
  ];
  if (detail.small) {
    parts.push(
      paintedBox(
        {
          x: width + PAD_DETAIL.seamGrowM * 2,
          y: PAD_DETAIL.seamM,
          z: length + PAD_DETAIL.seamGrowM * 2,
        },
        { x: 0, y: lower, z: 0 },
        PAD_DETAIL.seamColor,
        ["ny", "py"],
      ),
    );
  }
  return parts;
}

/**
 * A bumper plate on the bar `axis` ("x" or "z"), `centre` of its thickness at `at`, its face turned
 * outwards (`direction` 1: towards +axis). The lettering ring has the colour `ring`. The reduced
 * tier draws a plain disc with a hub.
 */
export function bumperPlate(
  spec: { at: Vec3; axis: "x" | "z"; direction: 1 | -1; ring: string; radius?: number },
  detail: GymDetail,
): BufferGeometry {
  const radius = spec.radius ?? PLATE.radiusM;
  const t = PLATE.thicknessM;
  const hub = PLATE.hubRadiusM + PLATE.hubLipM;
  const lipR = radius - PLATE.lipM;
  const faceY = t - PLATE.faceDipM;
  const ringOuter = hub + (lipR - hub) * PLATE.ring.toShare;
  const ringInner = hub + (lipR - hub) * PLATE.ring.fromShare;
  const profile: ProfilePoint[] = detail.small
    ? [
        { r: radius, y: 0 },
        { r: radius, y: t },
        { r: lipR, y: t },
        { r: lipR, y: faceY },
        { r: ringOuter, y: faceY, color: spec.ring },
        { r: ringInner, y: faceY },
        { r: hub, y: faceY },
        { r: hub, y: t, color: PLATE.hubColor },
        { r: PLATE.holeRadiusM, y: t, color: PLATE.hubColor },
        { r: PLATE.holeRadiusM, y: 0 },
        { r: radius, y: 0 },
      ]
    : [
        { r: radius, y: 0 },
        { r: radius, y: t },
        { r: ringOuter, y: t, color: spec.ring },
        { r: hub, y: t },
        { r: 0, y: t, color: PLATE.hubColor },
      ];
  // The profile's origin is the back of the plate: move it half a thickness inwards.
  const along = spec.at;
  const back = {
    x: along.x - (spec.axis === "x" ? spec.direction * t * HALF : 0),
    y: along.y,
    z: along.z - (spec.axis === "z" ? spec.direction * t * HALF : 0),
  };
  return revolve({
    profile,
    sides: detail.plateSides,
    color: PLATE.color,
    at: back,
    axis: spec.axis,
    direction: spec.direction,
  });
}

/** One station of the bar's outline, from the middle outwards: where, how thick, and the colour of the stretch to the next one. */
interface Station {
  y: number;
  r: number;
  color?: string | undefined;
}

/** The right half of the bar's outline, from its middle to its end. */
function barStations(detail: GymDetail): Station[] {
  const bar = OLYMPIC_BAR;
  const bands = detail.small ? bar.knurl.bands : 1;
  const span = bar.knurl.toM - bar.knurl.fromM;
  const bandLength = (span / bands) * bar.knurl.bandShare;
  const shaft = bar.shaftRadiusM;
  const stations: Station[] = [
    { y: 0, r: shaft },
    { y: bar.knurl.fromM, r: shaft },
  ];
  for (let i = 0; i < bands; i += 1) {
    const start = bar.knurl.fromM + (span / bands) * i;
    stations.push({ y: start, r: shaft, color: bar.knurl.color });
    stations.push({ y: start + bandLength, r: shaft });
  }
  stations.push({ y: bar.knurl.toM, r: shaft });
  stations.push({ y: bar.sleeve.fromM, r: shaft });
  stations.push({ y: bar.sleeve.fromM, r: bar.sleeve.radiusM });
  stations.push({ y: bar.lengthM * HALF, r: bar.sleeve.radiusM });
  return stations;
}

/**
 * The chrome Olympic bar along x, centred on `at`: sleeves at the ends, a shaft with dark knurl
 * bands where the hands go and a smooth middle, one solid of revolution. The right half's outline
 * is made once and mirrored for the left.
 */
export function olympicBar(at: Vec3, detail: GymDetail): BufferGeometry {
  const stations = barStations(detail);
  const last = stations[stations.length - 1];
  if (!last) throw new Error("the bar has no outline");
  const profile: ProfilePoint[] = [{ r: 0, y: -last.y }];
  for (let k = stations.length - 1; k >= 1; k -= 1) {
    const station = stations[k];
    if (station) profile.push({ r: station.r, y: -station.y, color: stations[k - 1]?.color });
  }
  stations.forEach((station, k) => {
    if (k < stations.length - 1) profile.push({ r: station.r, y: station.y, color: station.color });
  });
  profile.push({ r: last.r, y: last.y }, { r: 0, y: last.y });
  return revolve({
    profile,
    sides: detail.thinSides,
    color: OLYMPIC_BAR.color,
    at,
    axis: "x",
  });
}

/** The dark ring with a chrome clamp that holds the plates on a bar's sleeve, `at` its middle, along x. */
export function collar(at: Vec3, detail: GymDetail): BufferGeometry[] {
  const c = OLYMPIC_BAR.collar;
  const ring = revolve({
    profile: [
      { r: OLYMPIC_BAR.sleeve.radiusM, y: -c.lengthM * HALF },
      { r: c.radiusM, y: -c.lengthM * HALF },
      { r: c.radiusM, y: c.lengthM * HALF },
      { r: OLYMPIC_BAR.sleeve.radiusM, y: c.lengthM * HALF },
    ],
    sides: detail.thinSides,
    color: GYM_FINISH.paint,
    at,
    axis: "x",
  });
  const clamp = revolve({
    profile: [
      { r: c.radiusM, y: -c.clampLengthM * HALF },
      { r: c.clampRadiusM, y: -c.clampLengthM * HALF },
      { r: c.clampRadiusM, y: c.clampLengthM * HALF },
      { r: c.radiusM, y: c.clampLengthM * HALF },
    ],
    sides: detail.thinSides,
    color: GYM_FINISH.chrome,
    at,
    axis: "x",
  });
  return [ring, clamp];
}
