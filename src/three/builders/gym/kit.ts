import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Quaternion, Vector3 } from "three";

import type { Vec3 } from "@/lib/geometry";

import type { BoxFace } from "@/three/geometry/shapes";

import { block } from "../parts/style";

/**
 * The small kit the gym's equipment is built from: boxes, solids of revolution with a hard-edged
 * profile (a plate, a pulley, a dumbbell head, a kettlebell), straight tubes and bevelled slabs.
 * Every part is made in the item's own frame, non-indexed with position, normal, uv and colour, so
 * it merges into a batch with the rest.
 */

const HALF = 1 / 2;
const TAU = Math.PI * 2;
const QUARTER_TURN = Math.PI / 2;
const UP = new Vector3(0, 1, 0);
const VERTEX_SIZE = 3;
const UV_SIZE = 2;
/** The corners of a quad face (a sloped side of a frustum): its centre is their mean. */
const QUAD_CORNERS = 4;

/** Below this a length counts as zero (a degenerate triangle, a profile point on the axis). */
export const EPSILON = 1e-6;

/** A non-indexed geometry from flat arrays of positions, normals and colours (with zero uv, as the batches need). */
export function meshGeometry(
  positions: readonly number[],
  normals: readonly number[],
  colors: readonly number[],
): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, VERTEX_SIZE));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, VERTEX_SIZE));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, VERTEX_SIZE));
  geometry.setAttribute(
    "uv",
    new Float32BufferAttribute(
      new Float32Array((positions.length / VERTEX_SIZE) * UV_SIZE),
      UV_SIZE,
    ),
  );
  return geometry;
}

/** A painted box standing at `at` (its centre). Faces nobody sees can be left out. */
export function paintedBox(
  size: Vec3,
  at: Vec3,
  color: string,
  omit: readonly BoxFace[] = [],
): BufferGeometry {
  return block({ size, at, surface: null, color, omit });
}

/** A textured timber box at `at`. */
export function timberBox(size: Vec3, at: Vec3, color: string): BufferGeometry {
  return block({ size, at, surface: "timber", color });
}

/** A flat panel facing +z: only the front face of a box (two triangles), `at` its centre. */
export function facePanel(width: number, height: number, at: Vec3, color: string): BufferGeometry {
  return block({
    size: { x: width, y: height, z: 0 },
    at,
    surface: null,
    color,
    omit: ["px", "nx", "py", "ny", "nz"],
  });
}

/** One point of a profile: `r` from the axis, `y` along it; `color` paints the segment that starts here. */
export interface ProfilePoint {
  r: number;
  y: number;
  color?: string | undefined;
}

export interface RevolveSpec {
  /**
   * The outline in the half plane (radius, height), walked counter-clockwise: up the outer wall,
   * inwards across the top, down an inner wall, outwards across the bottom. That gives outward
   * normals. A corner is a corner (hard edge); the shading is smooth round the axis.
   */
  profile: readonly ProfilePoint[];
  sides: number;
  /** The colour of segments whose start point has none. */
  color: string;
  /** Hard facets round the axis (a hexagon) instead of smooth shading. */
  facets?: boolean;
  /** Turns the sides round the axis by this angle (a hexagon with a flat on top). */
  phase?: number;
  /** Where the profile's origin goes, and which axis its height runs along (default y). */
  at?: Vec3;
  axis?: "x" | "y" | "z";
  /** -1 turns the part end for end (the profile's top faces the other way). */
  direction?: 1 | -1;
}

const scratchTint = new Color();

/** The matrix that turns a revolved part's y axis onto `axis` (and flips it for direction -1), then moves it to `at`. */
function axisMatrix(axis: "x" | "y" | "z", direction: 1 | -1, at: Vec3): Matrix4 {
  const turn = new Quaternion();
  if (axis === "x") turn.setFromAxisAngle(new Vector3(0, 0, 1), -QUARTER_TURN);
  if (axis === "z") turn.setFromAxisAngle(new Vector3(1, 0, 0), QUARTER_TURN);
  if (direction === -1) {
    const flip = new Quaternion().setFromAxisAngle(
      axis === "x" ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0),
      Math.PI,
    );
    turn.premultiply(flip);
  }
  return new Matrix4().compose(new Vector3(at.x, at.y, at.z), turn, new Vector3(1, 1, 1));
}

/** A solid of revolution, built band by band from its profile. */
export function revolve(spec: RevolveSpec): BufferGeometry {
  const { profile, sides, facets = false, phase = 0 } = spec;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const edgeAB = new Vector3();
  const edgeAC = new Vector3();
  const cross = new Vector3();
  const expected = new Vector3();

  const emit = (
    corners: readonly [Vector3, Vector3, Vector3],
    vertexNormals: readonly [Vector3, Vector3, Vector3],
  ): void => {
    const [p, q, r] = corners;
    edgeAB.subVectors(q, p);
    edgeAC.subVectors(r, p);
    cross.crossVectors(edgeAB, edgeAC);
    if (cross.length() < EPSILON * EPSILON) return;
    expected.set(0, 0, 0);
    for (const n of vertexNormals) expected.add(n);
    const flip = cross.dot(expected) < 0;
    const order = flip ? [0, 2, 1] : [0, 1, 2];
    for (const index of order) {
      const point = corners[index];
      const normal = vertexNormals[index];
      if (!point || !normal) continue;
      positions.push(point.x, point.y, point.z);
      normals.push(normal.x, normal.y, normal.z);
      colors.push(scratchTint.r, scratchTint.g, scratchTint.b);
    }
  };

  for (let i = 0; i < profile.length - 1; i += 1) {
    const a = profile[i];
    const b = profile[i + 1];
    if (!a || !b) continue;
    const dr = b.r - a.r;
    const dy = b.y - a.y;
    const length = Math.hypot(dr, dy);
    if (length < EPSILON) continue;
    const nr = dy / length;
    const ny = -dr / length;
    scratchTint.set(a.color ?? spec.color);
    for (let j = 0; j < sides; j += 1) {
      const t0 = (j / sides) * TAU + phase;
      const t1 = ((j + 1) / sides) * TAU + phase;
      const tm = (t0 + t1) * HALF;
      const at = (r: number, y: number, t: number) =>
        new Vector3(r * Math.cos(t), y, r * Math.sin(t));
      const n = (t: number) => new Vector3(nr * Math.cos(t), ny, nr * Math.sin(t));
      const A = at(a.r, a.y, t0);
      const B = at(a.r, a.y, t1);
      const C = at(b.r, b.y, t1);
      const D = at(b.r, b.y, t0);
      const nA = facets ? n(tm) : n(t0);
      const nB = facets ? n(tm) : n(t1);
      const nC = nB;
      const nD = nA;
      emit([A, B, C], [nA, nB, nC]);
      emit([A, C, D], [nA, nC, nD]);
    }
  }

  const geometry = meshGeometry(positions, normals, colors);
  const { at = { x: 0, y: 0, z: 0 }, axis = "y", direction = 1 } = spec;
  return geometry.applyMatrix4(axisMatrix(axis, direction, at));
}

/** A straight round tube from `from` to `to`; `caps` closes its ends. */
export function tube(
  from: Vec3,
  to: Vec3,
  radius: number,
  sides: number,
  color: string,
  caps = false,
): BufferGeometry {
  const direction = new Vector3(to.x - from.x, to.y - from.y, to.z - from.z);
  const length = direction.length();
  const geometry = revolve({
    profile: caps
      ? [
          { r: 0, y: 0 },
          { r: radius, y: 0 },
          { r: radius, y: length },
          { r: 0, y: length },
        ]
      : [
          { r: radius, y: 0 },
          { r: radius, y: length },
        ],
    sides,
    color,
  });
  const turn = new Quaternion();
  if (length > 0) turn.setFromUnitVectors(UP, direction.divideScalar(length));
  return geometry.applyMatrix4(
    new Matrix4().compose(new Vector3(from.x, from.y, from.z), turn, new Vector3(1, 1, 1)),
  );
}

/** The outline of a circle (a tube's section) for a torus: mean radius `ringRadius`, half-width `a`, half-height `b`. */
export function ringProfile(
  ringRadius: number,
  a: number,
  b: number,
  points: number,
): ProfilePoint[] {
  return Array.from({ length: points + 1 }, (_, i) => {
    const angle = (i / points) * TAU;
    return { r: ringRadius + a * Math.cos(angle), y: b * Math.sin(angle) };
  });
}

/**
 * The outline of a sphere (or a squashed one) from the bottom pole to the top pole, `rings` bands
 * of latitude. `colorAt` paints a band by its index from the bottom.
 */
export function ballProfile(
  radius: number,
  rings: number,
  colorAt?: (band: number) => string | undefined,
): ProfilePoint[] {
  return Array.from({ length: rings + 1 }, (_, i) => {
    const angle = -QUARTER_TURN + (i / rings) * Math.PI;
    const r = Math.abs(Math.cos(angle)) < EPSILON ? 0 : radius * Math.cos(angle);
    return { r, y: radius * Math.sin(angle), color: colorAt?.(i) };
  });
}

export interface FrustumSpec {
  bottom: { w: number; l: number };
  top: { w: number; l: number };
  height: number;
  /** Centre of the bottom face. */
  at: Vec3;
  color: string;
}

/** A box whose top is smaller than its bottom (a bevelled cushion): four sloped sides and a top. */
export function frustum(spec: FrustumSpec): BufferGeometry {
  const { bottom, top, height, at } = spec;
  const corner = (width: number, length: number, y: number, sx: number, sz: number) =>
    new Vector3(at.x + sx * width * HALF, at.y + y, at.z + sz * length * HALF);
  const b = [
    corner(bottom.w, bottom.l, 0, -1, -1),
    corner(bottom.w, bottom.l, 0, 1, -1),
    corner(bottom.w, bottom.l, 0, 1, 1),
    corner(bottom.w, bottom.l, 0, -1, 1),
  ] as const;
  const t = [
    corner(top.w, top.l, height, -1, -1),
    corner(top.w, top.l, height, 1, -1),
    corner(top.w, top.l, height, 1, 1),
    corner(top.w, top.l, height, -1, 1),
  ] as const;
  const middle = new Vector3(at.x, at.y + height * HALF, at.z);
  const faces: readonly (readonly [Vector3, Vector3, Vector3, Vector3])[] = [
    [t[0], t[3], t[2], t[1]],
    [b[0], b[1], t[1], t[0]],
    [b[1], b[2], t[2], t[1]],
    [b[2], b[3], t[3], t[2]],
    [b[3], b[0], t[0], t[3]],
  ];
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  scratchTint.set(spec.color);
  const centre = new Vector3();
  const outward = new Vector3();
  const edgeA = new Vector3();
  const edgeB = new Vector3();
  const normal = new Vector3();
  for (const [p0, p1, p2, p3] of faces) {
    centre
      .copy(p0)
      .add(p1)
      .add(p2)
      .add(p3)
      .multiplyScalar(1 / QUAD_CORNERS);
    outward.subVectors(centre, middle);
    for (const [p, q, r] of [
      [p0, p1, p2],
      [p0, p2, p3],
    ] as const) {
      edgeA.subVectors(q, p);
      edgeB.subVectors(r, p);
      normal.crossVectors(edgeA, edgeB);
      if (normal.length() < EPSILON * EPSILON) continue;
      const flip = normal.dot(outward) < 0;
      normal.normalize();
      if (flip) normal.negate();
      for (const point of flip ? [p, r, q] : [p, q, r]) {
        positions.push(point.x, point.y, point.z);
        normals.push(normal.x, normal.y, normal.z);
        colors.push(scratchTint.r, scratchTint.g, scratchTint.b);
      }
    }
  }
  const geometry = meshGeometry(positions, normals, colors);
  return geometry;
}

/** A thin dark patch on one face of a box's place (a hole in an upright): that face only, two triangles. */
export function decal(size: Vec3, at: Vec3, color: string, face: BoxFace): BufferGeometry {
  const every: readonly BoxFace[] = ["px", "nx", "py", "ny", "pz", "nz"];
  return block({ size, at, surface: null, color, omit: every.filter((f) => f !== face) });
}
