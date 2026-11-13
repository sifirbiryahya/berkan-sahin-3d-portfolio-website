import type { BufferGeometry } from "three";

import { PATH_STYLE, drawnPaths, type GroundBox } from "@/config/districts";
import { GROUND_Y } from "@/config/world";

import { place, quadGeometry } from "@/three/geometry/shapes";

import { styled } from "./parts/style";

const QUARTER_TURN = Math.PI / 2;

/** One path box as a flat strip of tinted cobbles, lying just above the ground. */
function pathStrip(box: GroundBox): BufferGeometry {
  const strip = place(quadGeometry(box.maxX - box.minX, box.maxZ - box.minZ), {
    rotation: { x: -QUARTER_TURN, y: 0, z: 0 },
    position: {
      x: (box.minX + box.maxX) / 2,
      y: GROUND_Y + PATH_STYLE.lift,
      z: (box.minZ + box.maxZ) / 2,
    },
  });
  // World-projected texture and one colour everywhere: where two strips overlap at a junction
  // they draw the very same pixels, so nothing flickers.
  return styled(strip, "paving", PATH_STYLE.color);
}

/**
 * The paths of the expanding world (docs/adr/0019): the promenade, the path down from the square
 * and the connectors of the open districts' gates. Geometry only: the ground merges it into the
 * plaza's paving mesh, so the paths cost no draw call of their own.
 */
export function pathGeometries(): BufferGeometry[] {
  return drawnPaths().map(pathStrip);
}
