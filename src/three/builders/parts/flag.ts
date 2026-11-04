import { HOUSE, type HousePalette } from "@/config/builders";
import type { Vec3 } from "@/lib/geometry";

import type { MeshBatch } from "@/three/geometry/batch";
import { cylinderGeometry, flipWinding, place, quadGeometry } from "@/three/geometry/shapes";

import { styled } from "./style";

const { flag: FLAG } = HOUSE;

/**
 * A flag on a pole standing on the ridge at (x, z): the pole goes into the `timber` batch and the
 * cloth (a wavy strip, front and back) into the `walls` batch, painted in the flag colour.
 * Returns the middle of the cloth.
 */
export function addFlag(
  batches: { timber: MeshBatch; walls: MeshBatch },
  palette: HousePalette,
  at: { x: number; z: number },
  ridgeY: number,
): Vec3 {
  const pole = place(
    cylinderGeometry(FLAG.poleRadius, FLAG.poleRadius, FLAG.poleHeight, FLAG.poleSegments),
    { position: { x: at.x, y: ridgeY, z: at.z } },
  );
  batches.timber.add(styled(pole, "timber", palette.timber));

  const cloth = quadGeometry(
    FLAG.clothWidth,
    FLAG.clothHeight,
    FLAG.clothSegments.width,
    FLAG.clothSegments.height,
  );
  // A wave that grows from the pole to the free edge.
  const position = cloth.getAttribute("position");
  for (let i = 0; i < position.count; i += 1) {
    const t = position.getX(i) / FLAG.clothWidth + 1 / 2;
    position.setZ(i, FLAG.waveAmplitude * t * Math.sin(t * Math.PI * 2));
  }
  cloth.computeVertexNormals();
  const center = {
    x: at.x + FLAG.poleRadius + FLAG.clothWidth / 2,
    y: ridgeY + FLAG.poleHeight - FLAG.clothBelowTop - FLAG.clothHeight / 2,
    z: at.z,
  };
  place(cloth, { position: center });
  const back = flipWinding(cloth.clone());
  batches.walls.add(styled(cloth, "plaster", palette.flag));
  batches.walls.add(styled(back, "plaster", palette.flag));
  return center;
}
