import { BufferGeometry, Float32BufferAttribute, MathUtils } from "three";

import { ROOM_SCREEN } from "@/config/roomScreen";
import type { Vec3 } from "@/lib/geometry";

const VERTEX_SIZE = 3;
/** The middle of a side, as a share across it: the farthest a point is from both edges. */
const MIDDLE = 0.5;

/**
 * How much of the beam's light a point of one of its sides keeps, 0..1: `along` runs from the lens
 * (0) to the picture (1), `across` from one edge of the side (0) to the other (1). The light thins
 * out towards the picture and dies at the edges, so the cone has no hard outline.
 */
export function beamGlow(along: number, across: number): number {
  const { endShare, softEdgeShare } = ROOM_SCREEN.beam;
  const fromEdge = Math.min(across, 1 - across);
  const edge = MathUtils.smoothstep(fromEdge, 0, Math.min(softEdgeShare, MIDDLE));
  return edge * MathUtils.lerp(1, endShare, MathUtils.smoothstep(along, 0, 1));
}

/**
 * The four sides of the cone of light from the lens to the picture's corners, each a grid whose
 * vertex colours carry `beamGlow` (drawn additively, black adds nothing).
 */
export function beamGeometry(lens: Vec3, corners: readonly Vec3[]): BufferGeometry {
  const { along, across } = ROOM_SCREEN.beam.segments;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const row = across + 1;
  corners.forEach((corner, side) => {
    const next = corners[(side + 1) % corners.length] ?? corner;
    const first = positions.length / VERTEX_SIZE;
    for (let i = 0; i <= along; i += 1) {
      const t = i / along;
      for (let j = 0; j <= across; j += 1) {
        const s = j / across;
        const x = corner.x + (next.x - corner.x) * s;
        const y = corner.y + (next.y - corner.y) * s;
        const z = corner.z + (next.z - corner.z) * s;
        positions.push(
          lens.x + (x - lens.x) * t,
          lens.y + (y - lens.y) * t,
          lens.z + (z - lens.z) * t,
        );
        const glow = beamGlow(t, s);
        colors.push(glow, glow, glow);
      }
    }
    for (let i = 0; i < along; i += 1) {
      for (let j = 0; j < across; j += 1) {
        const a = first + i * row + j;
        const b = a + row;
        indices.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, VERTEX_SIZE));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, VERTEX_SIZE));
  geometry.setIndex(indices);
  return geometry;
}
