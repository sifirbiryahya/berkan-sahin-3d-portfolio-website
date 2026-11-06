import { BufferGeometry, Color, Float32BufferAttribute, type Vector3 } from "three";

import { ROCK } from "@/config/scenery";
import { SEA_LEVEL } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { paintByNormal, prepare } from "@/three/geometry/attributes";
import { clamp01, smoothstep } from "@/three/geometry/math";
import { between, mulberry32, spread, type Random } from "@/three/geometry/rng";
import { icosphereGeometry, jitterVertices, place } from "@/three/geometry/shapes";

import { styled } from "./style";

/**
 * Irregular rock for the mole, the island and the boulders: a tapering mass whose rings are pushed
 * in and out (bumps), stepped (ledges) and lifted a little at random, with faces that differ in
 * brightness and a wet, greener band at the water line. Flat shading, one geometry per rock.
 */

const FULL_TURN = Math.PI * 2;
const POSITION_SIZE = 3;
/** How much of a vertex bump is shared by all rings (vertical ridges) and how much is its own. */
const RIDGE_SHARE = 0.45;
/** Slow bumps along the circumference: how many lobes at most. */
const LOBES = 3;
/** Share of the gap between two vertices that a vertex may wander along the ring. */
const ANGLE_WANDER = 0.3;
const HASH_X = 73_856_093;
const HASH_Y = 19_349_663;
const HASH_Z = 83_492_791;
const HASH_SCALE = 1000;

export interface RockMassSpec {
  radiusTop: number;
  radiusBottom: number;
  bottom: number;
  top: number;
  segments: number;
  rings: number;
  relief: { bottom: number; top: number };
  ledge: number;
  vertical: number;
  seed: number;
}

/** A random number in [0, 1) that depends only on three numbers (a face normal): same face, same value. */
function faceUnit(x: number, y: number, z: number): number {
  return mulberry32(
    Math.imul(Math.round(x * HASH_SCALE), HASH_X) ^
      Math.imul(Math.round(y * HASH_SCALE), HASH_Y) ^
      Math.imul(Math.round(z * HASH_SCALE), HASH_Z),
  )();
}

/** The rock mass (no cap underneath: it stands in the water). Origin at the axis, y as given. */
export function rockMassGeometry(spec: RockMassSpec): BufferGeometry {
  const { radiusTop, radiusBottom, bottom, top, segments, rings, relief, ledge, vertical } = spec;
  const random = mulberry32(spec.seed);
  const height = top - bottom;
  const phases = Array.from({ length: LOBES }, () => between(random, 0, FULL_TURN));

  // The ring points. Rings run from the foot (r = 0) to the top (r = rings).
  const grid = Array.from({ length: rings + 1 }, (_, ring) => {
    const t = ring / rings;
    const baseRadius = radiusBottom + (radiusTop - radiusBottom) * t;
    const reliefHere = relief.bottom + (relief.top - relief.bottom) * t;
    const step = ring === rings ? 0 : ring % 2 === 0 ? ledge : -ledge;
    const lift = ring === 0 || ring === rings ? 0 : spread(random, (vertical * height) / rings);
    return Array.from({ length: segments }, (_, segment) => {
      const angle = ((segment + spread(random, ANGLE_WANDER)) / segments) * FULL_TURN;
      // A slow wave round the circumference (the same on every ring: ridges) plus a bump of its own.
      const lobes = phases.reduce(
        (sum, phase, lobe) => sum + Math.sin(angle * (lobe + 1) + phase) / LOBES,
        0,
      );
      const bump = RIDGE_SHARE * lobes + (1 - RIDGE_SHARE) * spread(random, 1);
      const radius = baseRadius * (1 + reliefHere * bump + step);
      return {
        x: Math.cos(angle) * radius,
        y: bottom + height * t + lift,
        z: Math.sin(angle) * radius,
      };
    });
  });

  const positions: number[] = [];
  const push = (...points: { x: number; y: number; z: number }[]) => {
    for (const p of points) positions.push(p.x, p.y, p.z);
  };
  for (let ring = 0; ring < rings; ring += 1) {
    const lower = grid[ring];
    const upper = grid[ring + 1];
    if (!lower || !upper) continue;
    for (let segment = 0; segment < segments; segment += 1) {
      const next = (segment + 1) % segments;
      const a = lower[segment];
      const b = lower[next];
      const c = upper[segment];
      const d = upper[next];
      if (!a || !b || !c || !d) continue;
      // Outward-facing winding; the diagonal alternates so the faces do not line up.
      if ((ring + segment) % 2 === 0) push(a, c, b, b, c, d);
      else push(a, c, d, a, d, b);
    }
  }
  // The top: a fan from the middle (the meadow or the tower hides it).
  const crown = grid[rings];
  if (crown) {
    const middle = { x: 0, y: top, z: 0 };
    for (let segment = 0; segment < segments; segment += 1) {
      const a = crown[segment];
      const b = crown[(segment + 1) % segments];
      if (a && b) push(middle, b, a);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, POSITION_SIZE));
  geometry.computeVertexNormals();
  return prepare(geometry);
}

/** A boulder: a squashed, strongly jittered icosphere, its centre a little above the water. */
export function boulderGeometry(radius: number, random: Random): BufferGeometry {
  const { detail, jitter, squash, lift } = ROCK.boulder;
  const shape = jitterVertices(icosphereGeometry(radius, detail), jitter * radius, random);
  return place(shape, {
    position: { x: 0, y: SEA_LEVEL + radius * lift, z: 0 },
    scale: { x: 1, y: squash, z: 1 },
  });
}

const wetColor = new Color(ROCK.wet.color);
const low = new Color();
const high = new Color();

/**
 * Paint a rock: `dark` at the foot to `light` at the top, a wet greener band at the water line,
 * and a different brightness per face (faces turned up are lighter). Texture UV comes from `rock`.
 */
export function paintRock(
  geometry: BufferGeometry,
  colors: { light: string; dark: string },
  extent: { bottom: number; top: number },
): BufferGeometry {
  styled(geometry, "rock", colors.light);
  low.set(colors.dark);
  high.set(colors.light);
  const { wet, tone, slope } = ROCK;
  return paintByNormal(geometry, (position: Vector3, normal: Vector3, out: Color) => {
    const share = clamp01((position.y - extent.bottom) / (extent.top - extent.bottom));
    out.lerpColors(low, high, share).multiplyScalar(ROCK.gain);
    out.lerp(
      wetColor,
      wet.amount * (1 - smoothstep(SEA_LEVEL, SEA_LEVEL + wet.height, position.y)),
    );
    const face = faceUnit(normal.x, normal.y, normal.z);
    out.multiplyScalar(1 + (face - 1 / 2) * tone + (normal.y - 1 / 2) * slope);
  });
}

export interface RockSpot {
  angleDeg: number;
  distance: number;
  radius: number;
}

/** The boulders of a list of spots (angle 0 = +x, 90 = +z), painted like the rock they stand by. */
export function boulderGeometries(
  spots: readonly RockSpot[],
  seed: number,
  colors: { light: string; dark: string },
  extent: { bottom: number; top: number },
): BufferGeometry[] {
  const random = mulberry32(seed);
  return spots.map((spot) => {
    const angle = degToRad(spot.angleDeg);
    const boulder = place(boulderGeometry(spot.radius, random), {
      position: { x: Math.cos(angle) * spot.distance, y: 0, z: Math.sin(angle) * spot.distance },
    });
    return paintRock(boulder, colors, extent);
  });
}
