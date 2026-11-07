import { CAMERA } from "@/config/camera";
import { houseClickHeightM } from "@/config/navigation";
import { HOUSES, type HouseId } from "@/config/routes";
import { HOUSE_PLACEMENTS, SPAWN_POINT } from "@/config/world";
import { degToRad, type Vec3 } from "@/lib/geometry";

import { writeRigPose, type RigPose } from "./rigMath";

/**
 * Framing: how far the camera must back off so that all four houses are in the picture, whatever
 * the shape of the screen (docs/adr/0012). Pure maths, no three.js. The camera follows the
 * character, so the picture is solved for the spawn point (the middle of the plaza, where the
 * visitor starts and where "Ana Sayfa" brings the character back to).
 *
 * The closed form of a flat view (half width = tan(fov/2) * aspect * distance) is not enough: the
 * houses stand 25 to 40 m in front of the lens while the orbit distance is measured to the feet of
 * the character, so a wide screen would back off for no reason. The check below projects the real
 * footprints and roofs through the real camera pose instead.
 */

const FLOATS_PER_POINT = 3;
const HALF = 1 / 2;
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

/**
 * The eight corners of a house's box: its footprint at the ground and at roof height (the click
 * height, `extraTopM` more for the flag and the label above).
 */
export function houseCorners(id: HouseId, extraTopM = 0): Vec3[] {
  const { position, yawDeg, footprint } = HOUSE_PLACEMENTS[id];
  const yaw = degToRad(yawDeg);
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const top = houseClickHeightM(id) + extraTopM;
  return [position.y, position.y + top].flatMap((height) =>
    CORNERS.map(([sx, sz]) => {
      const lx = sx * footprint.width * HALF;
      const lz = sz * footprint.depth * HALF;
      // Same convention as `pointAhead`: yaw 0 faces +z, a positive yaw turns towards +x.
      return {
        x: position.x + lx * cos + lz * sin,
        y: height,
        z: position.z - lx * sin + lz * cos,
      };
    }),
  );
}

/** Corners of every house at the ground and at roof height (flag and label headroom included). */
const FRAME_POINTS: Float64Array = buildFramePoints();

function buildFramePoints(): Float64Array {
  const corners = HOUSES.flatMap(({ id }) => houseCorners(id, CAMERA.fit.roofHeadroomM));
  const points = new Float64Array(corners.length * FLOATS_PER_POINT);
  corners.forEach((corner, index) => {
    const at = index * FLOATS_PER_POINT;
    points[at] = corner.x;
    points[at + 1] = corner.y;
    points[at + 2] = corner.z;
  });
  return points;
}

/** A width-to-height ratio that can be framed: finite and above zero. */
export function isUsableAspect(aspect: number): boolean {
  return Number.isFinite(aspect) && aspect > 0;
}

/** The pose of the check; reused, so the solver allocates nothing. */
const scratchPose: RigPose = {
  position: { x: 0, y: 0, z: 0 },
  lookAt: { x: 0, y: 0, z: 0 },
};

/**
 * Are all the framed points inside the picture of this pose (a camera that looks at `lookAt` with
 * the world's up as its up, as `camera.lookAt` does)?
 */
export function framesHouses(pose: RigPose, aspect: number): boolean {
  // No picture at all (a zero-sized canvas, NaN): nothing is framed.
  if (!isUsableAspect(aspect)) return false;
  const { position, lookAt } = pose;
  let fx = lookAt.x - position.x;
  let fy = lookAt.y - position.y;
  let fz = lookAt.z - position.z;
  const length = Math.hypot(fx, fy, fz);
  fx /= length;
  fy /= length;
  fz /= length;
  // right = forward x up(0,1,0), normalised; up = right x forward.
  const rightLength = Math.hypot(fz, fx);
  const rx = -fz / rightLength;
  const rz = fx / rightLength;
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;
  const tanHalfFov = Math.tan(degToRad(CAMERA.fovDeg) * HALF);
  const { marginX, marginTop, marginBottom } = CAMERA.fit;

  for (let at = 0; at < FRAME_POINTS.length; at += FLOATS_PER_POINT) {
    const dx = (FRAME_POINTS[at] ?? 0) - position.x;
    const dy = (FRAME_POINTS[at + 1] ?? 0) - position.y;
    const dz = (FRAME_POINTS[at + 2] ?? 0) - position.z;
    const depth = dx * fx + dy * fy + dz * fz;
    if (depth <= CAMERA.near) return false;
    const x = (dx * rx + dz * rz) / (depth * tanHalfFov * aspect);
    const y = (dx * ux + dy * uy + dz * uz) / (depth * tanHalfFov);
    if (Math.abs(x) > 1 - marginX) return false;
    if (y > 1 - marginTop || y < -1 + marginBottom) return false;
  }
  return true;
}

/** Do the houses fit when the camera orbits at `zoom * scale` (the elevation follows `zoom` alone)? */
function fitsAt(zoom: number, scale: number, aspect: number): boolean {
  writeRigPose(SPAWN_POINT, zoom, aspect, scratchPose, scale);
  return framesHouses(scratchPose, aspect);
}

/**
 * The smallest factor by which the default orbit distance is multiplied so that all four houses
 * are in the picture at this aspect ratio (found by bisection: the houses fit better the farther
 * the camera is). Between `CAMERA.fit.minScale` (a very wide screen) and `maxScale`.
 */
export function solveFitScale(aspect: number): number {
  const { minScale, maxScale } = CAMERA.fit;
  // Nothing to look at through a zero-wide picture: the farthest view. An infinitely wide one needs no more than the nearest.
  if (Number.isNaN(aspect) || aspect <= 0) return maxScale;
  if (aspect === Infinity) return minScale;
  const zoom = CAMERA.distance.default;
  if (fitsAt(zoom, minScale, aspect)) return minScale;
  let low: number = minScale;
  let high: number = maxScale;
  if (!fitsAt(zoom, high, aspect)) return high;
  for (let step = 0; step < CAMERA.fit.solveIterations; step += 1) {
    const middle = (low + high) * HALF;
    if (fitsAt(zoom, middle, aspect)) high = middle;
    else low = middle;
  }
  return high;
}

let cachedAspect = Number.NaN;
let cachedScale = 1;

/**
 * `solveFitScale` for the frame loop: the last answer is reused while the aspect stays put, so a
 * settled screen costs nothing and a resize or a turn of the phone solves once per frame.
 */
export function fitScaleForAspect(aspect: number): number {
  // A broken aspect (a zero-sized canvas) keeps the last answer instead of poisoning the cache.
  if (!isUsableAspect(aspect)) return cachedScale;
  if (!(Math.abs(aspect - cachedAspect) <= CAMERA.fit.aspectEpsilon)) {
    cachedAspect = aspect;
    cachedScale = solveFitScale(aspect);
  }
  return cachedScale;
}
