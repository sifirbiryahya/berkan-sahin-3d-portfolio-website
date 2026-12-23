import type { Vec3 } from "@/lib/geometry";

import track from "./coasterTrack.json";

/**
 * The roller coaster on the fun fair's east side (stage 18, docs/adr/0024, `FAIR_MODELS.coaster`): a
 * steel track with a hill and a loop. `coasterTrack.json` is the line its train follows, traced from
 * the model's rails by `scripts/trace-coaster.mjs` in the order the train runs it: point 0 is where
 * the front car stands at the station. World coordinates, metres, sRGB hex colours.
 */
export const COASTER = {
  /** Where the model's origin stands; it is sunk a little, so the lowest rail runs just over the ground. */
  center: { x: -18, y: -1.4, z: 75 },
  /** The ground under the track is closed to walkers: the rails come down to it. */
  solid: { minX: -27.6, maxX: -8.6, minZ: 53, maxZ: 97 },
  /**
   * Drawn when the track's model did not load: two rails of beams along the line, `everyPoints` points
   * to a beam, and a post under every `postEvery`-th beam that runs level enough (its up points up).
   */
  standIn: {
    everyPoints: 2,
    railM: 0.18,
    postEvery: 6,
    postM: 0.4,
    postMinUpY: 0.5,
    color: "#3a4047",
  },
  /** Half the distance between the two rails. */
  halfGaugeM: 0.555,
} as const;

export interface CoasterLine {
  lengthM: number;
  /** Points on the line between the rails, evenly spaced round the closed track (world, metres). */
  points: readonly Vec3[];
  /** The way up out of the car at each point (unit vectors). */
  ups: readonly Vec3[];
}

function toVec(point: readonly number[]): Vec3 {
  return { x: point[0] ?? 0, y: point[1] ?? 0, z: point[2] ?? 0 };
}

/** The train's line in the world. */
export const COASTER_LINE: CoasterLine = {
  lengthM: track.lengthM,
  points: track.points.map((point) => {
    const { x, y, z } = toVec(point);
    return { x: x + COASTER.center.x, y: y + COASTER.center.y, z: z + COASTER.center.z };
  }),
  ups: track.ups.map(toVec),
};
