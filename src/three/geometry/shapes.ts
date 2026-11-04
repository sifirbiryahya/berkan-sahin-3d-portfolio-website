import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from "three";

import type { Vec3 } from "@/lib/geometry";

import { prepare } from "./attributes";
import type { Random } from "./rng";
import { spread } from "./rng";

/** The faces of a box: positive/negative x, y, z (three's own face order). */
export type BoxFace = "px" | "nx" | "py" | "ny" | "pz" | "nz";

const FACE_ORDER: readonly BoxFace[] = ["px", "nx", "py", "ny", "pz", "nz"];
const FACE_VERTICES = 6;
const SLICED_ATTRIBUTES = [
  { name: "position", size: 3 },
  { name: "normal", size: 3 },
  { name: "uv", size: 2 },
] as const;

/** A box that can leave out faces nobody sees (the side against a wall, the bottom). */
export function boxGeometry(size: Vec3, omit: readonly BoxFace[] = []): BufferGeometry {
  const full = prepare(new BoxGeometry(size.x, size.y, size.z));
  if (omit.length === 0) return full;

  const kept = FACE_ORDER.map((face) => !omit.includes(face));
  const keptFaces = kept.filter(Boolean).length;
  const sliced = new BufferGeometry();
  for (const { name, size: itemSize } of SLICED_ATTRIBUTES) {
    const source = full.getAttribute(name).array;
    const target = new Float32Array(keptFaces * FACE_VERTICES * itemSize);
    let offset = 0;
    kept.forEach((keep, face) => {
      if (!keep) return;
      const start = face * FACE_VERTICES * itemSize;
      target.set(source.subarray(start, start + FACE_VERTICES * itemSize), offset);
      offset += FACE_VERTICES * itemSize;
    });
    sliced.setAttribute(name, new Float32BufferAttribute(target, itemSize));
  }
  full.dispose();
  return sliced;
}

/** A cylinder (or cone) standing on y = 0. */
export function cylinderGeometry(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  segments: number,
  openEnded = false,
): BufferGeometry {
  const geometry = prepare(
    new CylinderGeometry(radiusTop, radiusBottom, height, segments, 1, openEnded),
  );
  return geometry.translate(0, height / 2, 0);
}

/** A cone standing on y = 0. */
export function coneGeometry(radius: number, height: number, segments: number): BufferGeometry {
  return cylinderGeometry(0, radius, height, segments);
}

export function icosphereGeometry(radius: number, detail: number): BufferGeometry {
  return prepare(new IcosahedronGeometry(radius, detail));
}

/** A flat rectangle facing +z (optionally cut into segments, e.g. for a waving flag). */
export function quadGeometry(
  width: number,
  height: number,
  widthSegments = 1,
  heightSegments = 1,
): BufferGeometry {
  return prepare(new PlaneGeometry(width, height, widthSegments, heightSegments));
}

export interface Placement {
  position?: Vec3;
  /** Euler angles (x, y, z) in radians. */
  rotation?: Vec3;
  scale?: Vec3;
}

const matrix = new Matrix4();
const quaternion = new Quaternion();
const euler = new Euler();
const translation = new Vector3();
const scaling = new Vector3();
const ONE: Vec3 = { x: 1, y: 1, z: 1 };

/** The matrix of a placement (written into `target`). */
export function placementMatrix(placement: Placement, target = new Matrix4()): Matrix4 {
  const {
    position = { x: 0, y: 0, z: 0 },
    rotation = { x: 0, y: 0, z: 0 },
    scale = ONE,
  } = placement;
  quaternion.setFromEuler(euler.set(rotation.x, rotation.y, rotation.z));
  translation.set(position.x, position.y, position.z);
  scaling.set(scale.x, scale.y, scale.z);
  return target.compose(translation, quaternion, scaling);
}

/** Move/turn/scale a geometry in place. */
export function place(geometry: BufferGeometry, placement: Placement): BufferGeometry {
  return geometry.applyMatrix4(placementMatrix(placement, matrix));
}

const TRIANGLE_VERTICES = 3;

/** Reverse every triangle (and its normals): the back of a flag cloth, for example. */
export function flipWinding(geometry: BufferGeometry): BufferGeometry {
  for (const { name, size } of SLICED_ATTRIBUTES) {
    if (!geometry.hasAttribute(name)) continue;
    const attribute = geometry.getAttribute(name);
    const array = attribute.array;
    const swap = new Float32Array(size);
    for (let tri = 0; tri < attribute.count; tri += TRIANGLE_VERTICES) {
      const second = (tri + 1) * size;
      const third = (tri + 2) * size;
      swap.set(array.subarray(second, second + size));
      array.copyWithin(second, third, third + size);
      array.set(swap, third);
    }
    if (name === "normal") {
      for (let i = 0; i < array.length; i += 1) array[i] = -(array[i] ?? 0);
    }
    attribute.needsUpdate = true;
  }
  return geometry;
}

/** Push every vertex by a random amount, moving vertices that share a position together. */
export function jitterVertices(
  geometry: BufferGeometry,
  amount: number,
  random: Random,
  keepHeight = false,
): BufferGeometry {
  const position = geometry.getAttribute("position");
  const offsets = new Map<string, Vector3>();
  const KEY_SCALE = 1000;
  const point = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i);
    const key = `${Math.round(point.x * KEY_SCALE)},${Math.round(point.y * KEY_SCALE)},${Math.round(point.z * KEY_SCALE)}`;
    let offset = offsets.get(key);
    if (!offset) {
      const dx = spread(random, amount);
      const dy = spread(random, amount);
      const dz = spread(random, amount);
      offset = new Vector3(dx, keepHeight ? 0 : dy, dz);
      offsets.set(key, offset);
    }
    position.setXYZ(i, point.x + offset.x, point.y + offset.y, point.z + offset.z);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}
