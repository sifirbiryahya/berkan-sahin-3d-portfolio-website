import { Color, TorusGeometry } from "three";

import { ROOM_PROPS, type RoomItem } from "@/config/rooms";
import { degToRad } from "@/lib/geometry";

import { paintBy, prepare } from "@/three/geometry/attributes";
import { fbm2D } from "@/three/geometry/noise";
import { clamp01 } from "@/three/geometry/math";
import { icosphereGeometry, place } from "@/three/geometry/shapes";

import type { RoomKit } from "./kit";

export type RugItem = Extract<RoomItem, { kind: "rug" }>;

const HALF = 2;
const MIN_BAND = 0.02;
const GLOBE_LIFT = 0.5;
const GLOBE_SHAPE = { baseTaper: 0.8, columnFoot: 1.4 } as const;
const NOISE_OCTAVES = 3;
const NOISE_PERSISTENCE = 0.5;
const POLE_LATITUDE = 1.15;
const LAND_BLEND = 0.12;
const RING_SEGMENTS = 28;
const RING_TUBE_SEGMENTS = 6;
const ICE = "#f2f6fa";

const scratchOcean = new Color();
const scratchLand = new Color();
const scratchHigh = new Color();
const scratchIce = new Color();

/**
 * A rug: concentric rings of colour (the first is the border) that never overlap, so there is
 * nothing to fight over in depth or shadow, an octagonal medallion in the middle and a fringe.
 */
export function buildRug(kit: RoomKit, item: RugItem): void {
  const { rug } = ROOM_PROPS;
  const reference = Math.min(item.width, item.depth);
  const flat = (width: number, depth: number, x: number, z: number, color: string) => {
    if (width < MIN_BAND || depth < MIN_BAND) return;
    kit.box("flat", {
      size: { x: width, y: rug.height, z: depth },
      at: { x, y: rug.height / HALF, z },
      color,
      omit: ["ny"],
    });
  };
  rug.bands.forEach((band, index) => {
    const outerWidth = item.width - band.inset * reference * HALF;
    const outerDepth = item.depth - band.inset * reference * HALF;
    const next = rug.bands[index + 1];
    if (!next) {
      flat(outerWidth, outerDepth, 0, 0, band.color);
      return;
    }
    // A ring: two long strips and two short ones between them.
    const thickness = (next.inset - band.inset) * reference;
    const innerDepth = outerDepth - thickness * HALF;
    for (const side of [-1, 1]) {
      flat(outerWidth, thickness, 0, (side * (outerDepth - thickness)) / HALF, band.color);
      flat(thickness, innerDepth, (side * (outerWidth - thickness)) / HALF, 0, band.color);
    }
  });

  const radius = (reference * rug.medallion.share) / HALF;
  for (const [scale, color, lift] of [
    [1, rug.medallion.color, 1],
    [rug.medallion.innerShare, rug.medallion.inner, HALF],
  ] as const) {
    kit.cylinder("flat", {
      radiusTop: radius * scale,
      radiusBottom: radius * scale,
      height: rug.liftStep * lift,
      segments: rug.medallion.segments,
      at: { x: 0, y: rug.height, z: 0 },
      color,
    });
  }

  // Fringe along the two ends (strands run along x).
  const { fringe } = rug;
  const count = Math.floor(item.depth / fringe.gap);
  for (const side of [-1, 1]) {
    for (let i = 0; i < count; i += 1) {
      kit.box("flat", {
        size: { x: fringe.length, y: rug.liftStep, z: fringe.width },
        at: {
          x: side * (item.width / HALF + fringe.length / HALF),
          y: rug.liftStep,
          z: (i + 1 / HALF) * (item.depth / count) - item.depth / HALF,
        },
        color: fringe.color,
      });
    }
  }
}

/** A globe on a stand (floor item): base, column, a tilted sphere with continents and a brass ring. */
export function buildGlobe(kit: RoomKit): void {
  const { globe } = ROOM_PROPS;
  const tilt = degToRad(globe.tiltDeg);
  const centreY = globe.baseHeight + globe.columnHeight + globe.radius * GLOBE_LIFT;

  kit.cylinder("timber", {
    radiusTop: globe.baseRadius * GLOBE_SHAPE.baseTaper,
    radiusBottom: globe.baseRadius,
    height: globe.baseHeight,
    segments: RING_TUBE_SEGMENTS * HALF,
    at: { x: 0, y: 0, z: 0 },
    color: globe.wood,
  });
  kit.cylinder("timber", {
    radiusTop: globe.columnRadius,
    radiusBottom: globe.columnRadius * GLOBE_SHAPE.columnFoot,
    height: globe.columnHeight,
    segments: RING_TUBE_SEGMENTS,
    at: { x: 0, y: globe.baseHeight, z: 0 },
    color: globe.wood,
  });

  scratchOcean.set(globe.ocean);
  scratchLand.set(globe.land);
  scratchHigh.set(globe.landHigh);
  scratchIce.set(ICE);
  const sphere = paintBy(icosphereGeometry(globe.radius, globe.detail), (position, out) => {
    const longitude = Math.atan2(position.x, position.z);
    const latitude = Math.asin(
      clamp01(Math.abs(position.y / globe.radius)) * Math.sign(position.y),
    );
    const noise = fbm2D(
      globe.seed,
      longitude * globe.noiseScale,
      latitude * globe.noiseScale,
      NOISE_OCTAVES,
      NOISE_PERSISTENCE,
    );
    const land = clamp01((noise - globe.landThreshold) / LAND_BLEND);
    out.copy(scratchOcean).lerp(scratchLand.clone().lerp(scratchHigh, land * land), land);
    if (Math.abs(latitude) > POLE_LATITUDE) out.copy(scratchIce);
  });
  kit.add(
    "flat",
    place(sphere, { position: { x: 0, y: centreY, z: 0 }, rotation: { x: 0, y: 0, z: tilt } }),
  );

  // The meridian ring (a vertical torus facing the viewer), tilted with the globe.
  const ring = prepare(
    new TorusGeometry(globe.ringRadius, globe.ringTube, RING_TUBE_SEGMENTS, RING_SEGMENTS),
  );
  kit.addStyled(
    "flat",
    place(ring, { position: { x: 0, y: centreY, z: 0 }, rotation: { x: 0, y: 0, z: tilt } }),
    globe.brass,
  );
}
