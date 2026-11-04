import type { Matrix4 } from "three";

import { HOUSE, type RoofAxis, type RoofKind } from "@/config/builders";
import { degToRad, type Vec3 } from "@/lib/geometry";

import type { MeshBatch } from "@/three/geometry/batch";
import { boxGeometry, place, placementMatrix } from "@/three/geometry/shapes";
import { convexSolid, type SolidFace } from "@/three/geometry/solid";
import { applyPlanarUV } from "@/three/geometry/uv";
import { surfaceUV } from "@/three/materials/surfaces";

import { paint } from "@/three/geometry/attributes";
import { block } from "./style";

export interface RoofSpec {
  kind: RoofKind;
  axis: RoofAxis;
  /** Extent of the walls under the roof along x and z, and the z of their centre. */
  width: number;
  depth: number;
  centerZ: number;
  /** Height of the wall tops. */
  wallTop: number;
  color: string;
}

export interface RoofInfo {
  /** Height from the wall top to the ridge. */
  rise: number;
  /** Height of the ridge line (top of the roof surface). */
  ridgeY: number;
  /** Half of the ridge length measured along the ridge (0 for a pyramid). */
  ridgeHalf: number;
  /** Where the ridge runs: along x or along z. */
  ridgeAxis: RoofAxis;
}

const ROOF = HOUSE.roof;
const PITCH = degToRad(ROOF.pitchDeg);
const UP: Vec3 = { x: 0, y: 1, z: 0 };
const X_AXIS: Vec3 = { x: 1, y: 0, z: 0 };
const Z_AXIS: Vec3 = { x: 0, y: 0, z: 1 };

/** Frame of the roof: its ridge runs along z; turned a quarter when the ridge runs along x. */
function frameMatrix(turned: boolean, centerZ: number): Matrix4 {
  return placementMatrix({
    position: { x: 0, y: 0, z: centerZ },
    rotation: { x: 0, y: turned ? Math.PI / 2 : 0, z: 0 },
  });
}

/** Two sloping slabs and a ridge cap over a ridge along z (profile frame). */
function addGable(spec: RoofSpec, span: number, length: number, batch: MeshBatch): RoofInfo {
  const rise = (span / 2) * Math.tan(PITCH);
  const baseY = spec.wallTop + ROOF.lift;
  const slopeLength = span / 2 / Math.cos(PITCH) + ROOF.eaveOverhang;
  const ridgeLength = length + ROOF.gableOverhang * 2;
  const { tileSizeM, aspect } = surfaceUV("roof");

  for (const side of [1, -1]) {
    const down: Vec3 = { x: side * Math.cos(PITCH), y: -Math.sin(PITCH), z: 0 };
    const normal: Vec3 = { x: side * Math.sin(PITCH), y: Math.cos(PITCH), z: 0 };
    const surfaceCenter = {
      x: (down.x * slopeLength) / 2,
      y: baseY + rise + (down.y * slopeLength) / 2,
    };
    const slab = boxGeometry({ x: slopeLength, y: ROOF.thickness, z: ridgeLength });
    place(slab, { rotation: { x: 0, y: 0, z: -side * PITCH } });
    place(slab, {
      position: {
        x: surfaceCenter.x - (normal.x * ROOF.thickness) / 2,
        y: surfaceCenter.y - (normal.y * ROOF.thickness) / 2,
        z: 0,
      },
    });
    applyPlanarUV(slab, tileSizeM, Z_AXIS, down, aspect);
    batch.add(paint(slab, spec.color), frameMatrix(spec.axis === "x", spec.centerZ));
  }

  batch.add(
    block({
      size: { x: ROOF.ridgeWidth, y: ROOF.ridgeHeight, z: ridgeLength },
      at: { x: 0, y: baseY + rise, z: 0 },
      surface: "roof",
      color: ROOF.ridgeColor,
    }),
    frameMatrix(spec.axis === "x", spec.centerZ),
  );
  return { rise, ridgeY: baseY + rise, ridgeHalf: length / 2, ridgeAxis: spec.axis };
}

/** A hip roof (four slopes, a short ridge) with a fascia, built with the ridge along x. */
function addHip(spec: RoofSpec, long: number, short: number, batch: MeshBatch): RoofInfo {
  const rise = (short / 2) * Math.tan(PITCH);
  const baseY = spec.wallTop + ROOF.lift;
  const eaveY = baseY - ROOF.eaveOverhang * Math.tan(PITCH);
  const skirtY = eaveY - ROOF.hipSkirt;
  const ridgeY = baseY + rise;
  const hw = long / 2 + ROOF.eaveOverhang;
  const hd = short / 2 + ROOF.eaveOverhang;
  const rl = (long - short) / 2;

  const corner = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
  const [a, b, c, d] = [
    corner(-hw, eaveY, -hd),
    corner(hw, eaveY, -hd),
    corner(hw, eaveY, hd),
    corner(-hw, eaveY, hd),
  ];
  const skirt = (p: Vec3): Vec3 => corner(p.x, skirtY, p.z);
  const [fa, fb, fc, fd] = [skirt(a), skirt(b), skirt(c), skirt(d)] as const;
  const r1 = corner(-rl, ridgeY, 0);
  const r2 = corner(rl, ridgeY, 0);
  const s = Math.sin(PITCH);
  const co = Math.cos(PITCH);
  const faces: SolidFace[] = [
    { points: [d, c, r2, r1], uAxis: X_AXIS, vAxis: { x: 0, y: -s, z: co } },
    { points: [b, a, r1, r2], uAxis: X_AXIS, vAxis: { x: 0, y: -s, z: -co } },
    { points: [c, b, r2], uAxis: Z_AXIS, vAxis: { x: co, y: -s, z: 0 } },
    { points: [a, d, r1], uAxis: Z_AXIS, vAxis: { x: -co, y: -s, z: 0 } },
    { points: [d, c, fc, fd], uAxis: X_AXIS, vAxis: UP },
    { points: [b, a, fa, fb], uAxis: X_AXIS, vAxis: UP },
    { points: [c, b, fb, fc], uAxis: Z_AXIS, vAxis: UP },
    { points: [a, d, fd, fa], uAxis: Z_AXIS, vAxis: UP },
    { points: [fa, fb, fc, fd], uAxis: X_AXIS, vAxis: Z_AXIS },
  ];
  const { tileSizeM, aspect } = surfaceUV("roof");
  const turned = spec.width < spec.depth;
  batch.add(
    paint(convexSolid(faces, tileSizeM, aspect), spec.color),
    frameMatrix(turned, spec.centerZ),
  );
  if (rl > 0) {
    batch.add(
      block({
        size: { x: rl * 2 + ROOF.ridgeWidth, y: ROOF.ridgeHeight, z: ROOF.ridgeWidth },
        at: { x: 0, y: ridgeY, z: 0 },
        surface: "roof",
        color: ROOF.ridgeColor,
      }),
      frameMatrix(turned, spec.centerZ),
    );
  }
  return { rise, ridgeY, ridgeHalf: rl, ridgeAxis: turned ? "z" : "x" };
}

/** Add the roof of a house to the `roof` batch and report where its ridge is. */
export function addRoof(spec: RoofSpec, batch: MeshBatch): RoofInfo {
  if (spec.kind === "hip") {
    const long = Math.max(spec.width, spec.depth);
    const short = Math.min(spec.width, spec.depth);
    return addHip(spec, long, short, batch);
  }
  const zAxis = spec.axis === "z";
  return addGable(spec, zAxis ? spec.width : spec.depth, zAxis ? spec.depth : spec.width, batch);
}

/** Height from the wall top to the ridge of a gable roof over a given span. */
export function gableRise(span: number): number {
  return (span / 2) * Math.tan(PITCH);
}
