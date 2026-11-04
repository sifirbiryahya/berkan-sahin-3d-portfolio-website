import { HOUSE, type HousePalette } from "@/config/builders";
import type { Vec3 } from "@/lib/geometry";

import type { MeshBatch } from "@/three/geometry/batch";

import { block } from "./style";

const { chimney: CHIMNEY } = HOUSE;

/**
 * A stone chimney through the roof, standing at (x, z): its body starts inside the walls and ends
 * above the ridge, with a slightly wider cap. Returns the point on top of it.
 */
export function addChimney(
  stone: MeshBatch,
  palette: HousePalette,
  at: { x: number; z: number },
  wallTop: number,
  ridgeY: number,
): Vec3 {
  const baseY = wallTop - CHIMNEY.embed;
  const topY = ridgeY + CHIMNEY.aboveRidge;
  const bodyTop = topY - CHIMNEY.capHeight;
  stone.add(
    block({
      size: { x: CHIMNEY.width, y: bodyTop - baseY, z: CHIMNEY.width },
      at: { x: at.x, y: (baseY + bodyTop) / 2, z: at.z },
      surface: "stone",
      color: palette.stone,
      omit: ["ny"],
    }),
  );
  stone.add(
    block({
      size: {
        x: CHIMNEY.width + CHIMNEY.capOverhang * 2,
        y: CHIMNEY.capHeight,
        z: CHIMNEY.width + CHIMNEY.capOverhang * 2,
      },
      at: { x: at.x, y: bodyTop + CHIMNEY.capHeight / 2, z: at.z },
      surface: "stone",
      color: palette.stone,
    }),
  );
  return { x: at.x, y: topY, z: at.z };
}
