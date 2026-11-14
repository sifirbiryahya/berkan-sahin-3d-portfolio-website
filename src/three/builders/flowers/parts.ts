import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Vector3,
  type ColorRepresentation,
} from "three";

import {
  FLOWER_STYLE,
  type BladeSpec,
  type PetalFanSpec,
  type Range,
  type ShadeRange,
  type StemSpec,
} from "@/config/flowers";
import { degToRad } from "@/lib/geometry";

import { paintBy, prepare } from "@/three/geometry/attributes";
import { between, type Random } from "@/three/geometry/rng";
import { icosphereGeometry } from "@/three/geometry/shapes";

/**
 * The flat low-poly pieces the garden's flowers are made of (stage 12B): prisms for stems, cones,
 * discs, bent leaf blades and fans of petal triangles. Every piece is a triangle soup with the
 * merged parts' attributes (`prepare`), painted with vertex colours, and drawn with the two-sided
 * leaf and petal materials, so a triangle's winding does not matter (flat discs that face up are
 * wound upwards all the same: the water and the lily pads use the one-sided flat material).
 */

export type Triangle = readonly [Vector3, Vector3, Vector3];

const COMPONENTS = 3;
const TAU = Math.PI * 2;
const HALF = 0.5;
/** A blade stands straight up to this share of its length, then bends over. */
const KNEE_SHARE = 0.6;
const UP = new Vector3(0, 1, 0);

/** What a clump of a species is made of: the stems and leaves, the flower heads, a leafy shrub. */
export interface FlowerClump {
  /** Stems and leaf blades (the two-sided leaf material). */
  leaves: BufferGeometry[];
  /** Flower heads (the petal material). */
  blooms: BufferGeometry[];
  /** A leafy mound under the heads (the canopy material), when the species has one. */
  shrub: BufferGeometry[];
}

export function emptyClump(): FlowerClump {
  return { leaves: [], blooms: [], shrub: [] };
}

/** A species' builder: a clump of one colour on y = 0, from a seeded random source. */
export type SpeciesBuilder = (random: Random, color: string) => FlowerClump;

/** A shade that goes from `foot` at y = 0 to `tip` at y = `height` (clamped). */
export function ramp(shade: ShadeRange, height: number): (point: Vector3) => number {
  const [foot, tip] = shade;
  return (point) => foot + (tip - foot) * Math.min(1, Math.max(0, point.y / height));
}

/** Triangles to a mergeable geometry, one colour (times `shade` of each point). */
export function soup(
  triangles: readonly Triangle[],
  color: ColorRepresentation,
  shade: (point: Vector3) => number = () => 1,
): BufferGeometry {
  const base = new Color(color);
  const positions = new Float32Array(triangles.length * COMPONENTS * COMPONENTS);
  const colors = new Float32Array(positions.length);
  let offset = 0;
  for (const triangle of triangles) {
    for (const point of triangle) {
      const factor = shade(point);
      positions[offset] = point.x;
      positions[offset + 1] = point.y;
      positions[offset + 2] = point.z;
      colors[offset] = base.r * factor;
      colors[offset + 1] = base.g * factor;
      colors[offset + 2] = base.b * factor;
      offset += COMPONENTS;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, COMPONENTS));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, COMPONENTS));
  geometry.computeVertexNormals();
  return prepare(geometry);
}

/** A point at `angle` round the y axis, `radius` out and `y` up. */
export function polar(angle: number, radius: number, y: number): Vector3 {
  return new Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
}

/** A prism (open at both ends) from y = 0 up to `height`, narrowing from `bottom` to `top`. */
export function column(
  bottom: number,
  top: number,
  height: number,
  sides: number,
  color: ColorRepresentation,
  shade?: (point: Vector3) => number,
): BufferGeometry {
  const triangles: Triangle[] = [];
  for (let i = 0; i < sides; i += 1) {
    const a = (i / sides) * TAU;
    const b = ((i + 1) / sides) * TAU;
    const foot = [polar(a, bottom, 0), polar(b, bottom, 0)] as const;
    const head = [polar(a, top, height), polar(b, top, height)] as const;
    triangles.push([foot[0], head[1], foot[1]], [foot[0], head[0], head[1]]);
  }
  return soup(triangles, color, shade);
}

/** A cone (open below) standing on y = 0, its point at `height`. */
export function cone(
  radius: number,
  height: number,
  sides: number,
  color: ColorRepresentation,
  shade?: (point: Vector3) => number,
): BufferGeometry {
  const apex = new Vector3(0, height, 0);
  const triangles: Triangle[] = [];
  for (let i = 0; i < sides; i += 1) {
    triangles.push([
      polar((i / sides) * TAU, radius, 0),
      apex,
      polar(((i + 1) / sides) * TAU, radius, 0),
    ]);
  }
  return soup(triangles, color, shade);
}

/** A flat disc facing up (+y) at height `y`: a fan of `sides` triangles. */
export function disc(
  radius: number,
  sides: number,
  y: number,
  color: ColorRepresentation,
  shade?: (point: Vector3) => number,
): BufferGeometry {
  const middle = new Vector3(0, y, 0);
  const triangles: Triangle[] = [];
  for (let i = 0; i < sides; i += 1) {
    triangles.push([
      middle,
      polar(((i + 1) / sides) * TAU, radius, y),
      polar((i / sides) * TAU, radius, y),
    ]);
  }
  return soup(triangles, color, shade);
}

/**
 * A leaf blade standing on y = 0: a quad up to just over half its length, then a triangle that
 * bends over by `bendDeg` towards +z.
 */
export function blade(
  length: number,
  width: number,
  bendDeg: number,
  color: ColorRepresentation,
  shade: ShadeRange = FLOWER_STYLE.bladeShade,
): BufferGeometry {
  const bend = degToRad(bendDeg);
  const knee = length * KNEE_SHARE;
  const half = width / 2;
  const rest = length - knee;
  const footLeft = new Vector3(-half, 0, 0);
  const footRight = new Vector3(half, 0, 0);
  const kneeLeft = new Vector3(-half, knee, 0);
  const kneeRight = new Vector3(half, knee, 0);
  const tip = new Vector3(0, knee + Math.cos(bend) * rest, Math.sin(bend) * rest);
  return soup(
    [
      [footLeft, footRight, kneeRight],
      [footLeft, kneeRight, kneeLeft],
      [kneeLeft, kneeRight, tip],
    ],
    color,
    ramp(shade, tip.y),
  );
}

const MATRIX = new Matrix4();
const TILT = new Matrix4();

/** Leans a part (standing on y = 0, opening +y) out by `tilt` towards +z, turns it by `yaw`, moves it to `at`. */
export function orient(
  geometry: BufferGeometry,
  at: Vector3,
  yaw: number,
  tilt: number,
): BufferGeometry {
  MATRIX.makeRotationY(yaw).multiply(TILT.makeRotationX(tilt));
  return geometry.applyMatrix4(MATRIX).translate(at.x, at.y, at.z);
}

const QUATERNION = new Quaternion();
const SCALING = new Vector3(1, 1, 1);

/** Moves a part standing on y = 0 to `at`, its +y turned to `axis` (a unit vector). */
export function standOn(geometry: BufferGeometry, at: Vector3, axis: Vector3): BufferGeometry {
  QUATERNION.setFromUnitVectors(UP, axis);
  return geometry.applyMatrix4(MATRIX.compose(at, QUATERNION, SCALING));
}

/** A whole number from `range.min` to `range.max`, both inclusive. */
export function whole(random: Random, range: Range): number {
  return range.min + Math.floor(random() * (range.max - range.min + 1));
}

/** A point on the ground in a disc of `reach` metres round the origin, evenly spread. */
export function groundPoint(random: Random, reach: number): Vector3 {
  const angle = random() * TAU;
  const distance = reach * FLOWER_STYLE.reachSpread * Math.sqrt(random());
  return new Vector3(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
}

interface Stem {
  geometry: BufferGeometry;
  /** Where it ends, and which way it points there. */
  top: Vector3;
  axis: Vector3;
}

/** A stem from `base`, `height` long, leaning out by a random angle of the spec, towards a random side. */
export function growStem(
  random: Random,
  base: Vector3,
  height: number,
  spec: StemSpec,
  color: ColorRepresentation = FLOWER_STYLE.stemColor,
): Stem {
  const yaw = random() * TAU;
  const lean = degToRad(between(random, spec.leanDeg.min, spec.leanDeg.max));
  const axis = new Vector3(
    Math.sin(lean) * Math.cos(yaw),
    Math.cos(lean),
    Math.sin(lean) * Math.sin(yaw),
  );
  const geometry = standOn(
    column(
      spec.radius,
      spec.radius,
      height,
      spec.sides,
      color,
      ramp(FLOWER_STYLE.stemShade, height),
    ),
    base,
    axis,
  );
  return { geometry, top: base.clone().addScaledVector(axis, height), axis };
}

/** The leaf blades round the foot of a clump, turned evenly round it (a little off). */
export function blades(random: Random, spec: BladeSpec, at = new Vector3()): BufferGeometry[] {
  const start = random() * TAU;
  return Array.from({ length: spec.count }, (_, index) => {
    const length = between(random, spec.length.min, spec.length.max);
    const tilt = degToRad(between(random, spec.tiltDeg.min, spec.tiltDeg.max));
    const yaw = start + (index / spec.count) * TAU + (random() - HALF) * HALF;
    return orient(blade(length, spec.width, spec.bendDeg, spec.color), at, yaw, tilt);
  });
}

/**
 * A fan of flat petals round the +y axis, `radius` out: triangles (inner edge to a tip) or kites
 * (widest part part-way out), rising `liftDeg` from flat; brighter towards the tips.
 */
export function petalFan(
  spec: PetalFanSpec,
  radius: number,
  color: ColorRepresentation,
  shade: ShadeRange,
): BufferGeometry {
  const lift = degToRad(spec.liftDeg);
  const sector = TAU / spec.count;
  const half = (sector * spec.width) / 2;
  const at = (angle: number, share: number) =>
    polar(angle, Math.cos(lift) * radius * share, Math.sin(lift) * radius * share);
  const triangles: Triangle[] = [];
  for (let i = 0; i < spec.count; i += 1) {
    const angle = i * sector;
    const innerLeft = at(angle - half, spec.inner);
    const innerRight = at(angle + half, spec.inner);
    const tip = at(angle, 1);
    if (spec.kiteAt > 0) {
      const widest = spec.inner + (1 - spec.inner) * spec.kiteAt;
      const left = at(angle - half, widest);
      const right = at(angle + half, widest);
      triangles.push([innerLeft, left, right], [innerLeft, right, innerRight], [left, tip, right]);
    } else {
      triangles.push([innerLeft, tip, innerRight]);
    }
  }
  const reach = Math.cos(lift) * radius;
  const [foot, tip] = shade;
  return soup(
    triangles,
    color,
    (point) => foot + (tip - foot) * Math.min(1, Math.hypot(point.x, point.z) / reach),
  );
}

/**
 * A low ball (a 20-sided icosahedron) of `radius`, squashed to `height` tall, its middle at
 * `at`; darker at the bottom, brighter at the top.
 */
export function ball(
  at: Vector3,
  radius: number,
  height: number,
  color: ColorRepresentation,
  shade: ShadeRange,
): BufferGeometry {
  const base = new Color(color);
  const [foot, tip] = shade;
  const geometry = icosphereGeometry(1, 0);
  geometry.scale(radius, height / 2, radius).translate(at.x, at.y, at.z);
  return paintBy(geometry, (point, out) => {
    const share = (point.y - at.y) / height + HALF;
    out.copy(base).multiplyScalar(foot + (tip - foot) * Math.min(1, Math.max(0, share)));
  });
}
