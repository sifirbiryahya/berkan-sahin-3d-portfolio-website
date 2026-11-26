import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

import type { Vec3 } from "@/lib/geometry";

import { prepare } from "./attributes";

/** How much of its width (x and z) a bevelled box keeps at its top and at its bottom (0..1). */
export interface Taper {
  top: number;
  bottom: number;
}

/** Triangles of a chamfered box: 6 faces, 12 edge strips and 8 corners. */
export const BEVEL_BOX_TRIANGLES = 44;

const AXES = [0, 1, 2] as const;
const SIGNS = [-1, 1] as const;
const Y = 1;
const COMPONENTS = 3;

type Axis = (typeof AXES)[number];
type Tuple = [number, number, number];

/** The two axes that are not `axis`, in order. */
function others(axis: Axis): [Axis, Axis] {
  const rest = AXES.filter((candidate) => candidate !== axis);
  return [rest[0] ?? 0, rest[1] ?? 0];
}

/**
 * A box with chamfered edges, optionally narrower at the top and/or bottom (a limb, a flared coat,
 * a boot shaft). `size` is the extent of the widest end; the part stays inside that box, so it can
 * replace a plain box without touching what its neighbours were measured against. Every vertex
 * carries the normal of the face it lies on: the faces stay flat and the chamfer shades smoothly
 * from one face to the next, so it reads as rounded. Non-indexed, with zero uv: ready to `paint`.
 */
export function bevelBoxGeometry(size: Vec3, bevel: number, taper?: Taper): BufferGeometry {
  // A flat or negative side would divide by zero in the face normals (and has no volume to bevel).
  if (!(size.x > 0 && size.y > 0 && size.z > 0)) {
    throw new RangeError(
      `bevelBoxGeometry needs every size above 0 (got ${size.x}, ${size.y}, ${size.z})`,
    );
  }
  const half: Tuple = [size.x / 2, size.y / 2, size.z / 2];
  const edge = Math.min(bevel, ...half);
  const inner: Tuple = [half[0] - edge, half[1] - edge, half[2] - edge];
  const top = taper?.top ?? 1;
  const bottom = taper?.bottom ?? 1;

  const positions: number[] = [];
  const normals: number[] = [];

  /** The face normal of a side face under the taper: a leaning wall tilts its normal up or down. */
  const faceNormal = (axis: Axis, sign: number): Tuple => {
    const normal: Tuple = [0, 0, 0];
    normal[axis] = sign;
    if (axis !== Y) normal[Y] = ((bottom - top) * half[axis]) / (2 * half[Y]);
    const length = Math.hypot(...normal);
    return [normal[0] / length, normal[1] / length, normal[2] / length];
  };

  const squeeze = (point: Tuple): Tuple => {
    const along = (point[Y] + half[Y]) / (2 * half[Y]);
    const scale = bottom + (top - bottom) * along;
    return [point[0] * scale, point[Y], point[2] * scale];
  };

  type Corner = { point: Tuple; normal: Tuple };
  const corner = (point: Tuple, normal: Tuple): Corner => ({ point: squeeze(point), normal });

  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const facing = new Vector3();

  /** One triangle, wound so that it faces the way its vertex normals point. */
  const triangle = (p: Corner, q: Corner, r: Corner): void => {
    a.set(...q.point).sub(new Vector3(...p.point));
    b.set(...r.point).sub(new Vector3(...p.point));
    c.crossVectors(a, b);
    facing
      .set(...p.normal)
      .add(new Vector3(...q.normal))
      .add(new Vector3(...r.normal));
    const ordered = c.dot(facing) >= 0 ? [p, q, r] : [p, r, q];
    for (const vertex of ordered) {
      positions.push(...vertex.point);
      normals.push(...vertex.normal);
    }
  };

  const quad = (p: Corner, q: Corner, r: Corner, s: Corner): void => {
    triangle(p, q, r);
    triangle(p, r, s);
  };

  // The six faces, shrunk by the bevel.
  for (const axis of AXES) {
    const [u, v] = others(axis);
    for (const sign of SIGNS) {
      const normal = faceNormal(axis, sign);
      const at = (su: number, sv: number): Corner => {
        const point: Tuple = [0, 0, 0];
        point[axis] = sign * half[axis];
        point[u] = su * inner[u];
        point[v] = sv * inner[v];
        return corner(point, normal);
      };
      quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1));
    }
  }

  // The twelve edge strips: one for every pair of axes, every pair of signs.
  for (const axis of AXES) {
    const [first, second] = others(axis);
    for (const s1 of SIGNS) {
      for (const s2 of SIGNS) {
        const n1 = faceNormal(first, s1);
        const n2 = faceNormal(second, s2);
        const at = (along: number, onFirst: boolean): Corner => {
          const point: Tuple = [0, 0, 0];
          point[axis] = along * inner[axis];
          point[first] = s1 * (onFirst ? half[first] : inner[first]);
          point[second] = s2 * (onFirst ? inner[second] : half[second]);
          return corner(point, onFirst ? n1 : n2);
        };
        quad(at(-1, true), at(1, true), at(1, false), at(-1, false));
      }
    }
  }

  // The eight corners: one triangle across each.
  for (const sx of SIGNS) {
    for (const sy of SIGNS) {
      for (const sz of SIGNS) {
        const signs: Tuple = [sx, sy, sz];
        const vertex = (onAxis: Axis): Corner => {
          const point: Tuple = [0, 0, 0];
          for (const axis of AXES) {
            point[axis] = (signs[axis] ?? 1) * (axis === onAxis ? half[axis] : inner[axis]);
          }
          return corner(point, faceNormal(onAxis, signs[onAxis] ?? 1));
        };
        triangle(vertex(0), vertex(1), vertex(2));
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, COMPONENTS));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, COMPONENTS));
  return prepare(geometry);
}
