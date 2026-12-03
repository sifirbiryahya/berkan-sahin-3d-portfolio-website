import { GYM_AWNING, GYM_HALL, awningBulbs, awningPosts, type GymDetail } from "@/config/gym";

import { bulb } from "../lunapark/parts";
import type { GymBatches } from "./batches";
import { addRubberFloor } from "./ground";
import { paintedBox } from "./kit";

const HALF = 1 / 2;

/**
 * The awning along the hall's west side (stage 16C): steel posts on two lines, a navy canvas roof
 * that falls from the wall towards the hall (two slabs: the canvas, then a valance along its front
 * edge) and warm bulbs under it on the glass batch.
 */
function addAwning(batches: GymBatches): void {
  const { westX, eastX, fromZ, toZ, postSizeM, postColor, roof } = GYM_AWNING;
  const posts = awningPosts();
  const heightAt = (x: number) =>
    roof.frontY + (roof.riseM * (eastX - x)) / (eastX - westX) - roof.thicknessM;
  for (const post of posts) {
    const height = heightAt(post.x);
    batches.flat.add(
      paintedBox(
        { x: postSizeM, y: height, z: postSizeM },
        { x: post.x, y: height * HALF, z: post.z },
        postColor,
        ["ny"],
      ),
    );
  }
  // The canvas: a slab tilted down towards the front (east), past the posts by the overhang.
  const width = eastX - westX + roof.overhangM * 2;
  const length = toZ - fromZ + roof.overhangM * 2;
  const slope = Math.atan2(roof.riseM, eastX - westX);
  const canvas = paintedBox(
    { x: width / Math.cos(slope), y: roof.thicknessM, z: length },
    { x: 0, y: 0, z: 0 },
    roof.color,
  );
  // A turn about z lifts +x: the negative one lowers the front (east) edge.
  canvas.rotateZ(-slope);
  canvas.translate(
    (westX + eastX) * HALF,
    roof.frontY + roof.riseM * HALF - roof.thicknessM * HALF,
    (fromZ + toZ) * HALF,
  );
  batches.flat.add(canvas);
  const frontX = eastX + roof.overhangM;
  batches.flat.add(
    paintedBox(
      { x: roof.valance.thicknessM, y: roof.valance.heightM, z: length },
      {
        x: frontX,
        y:
          roof.frontY -
          (roof.riseM * roof.overhangM) / (eastX - westX) -
          roof.valance.heightM * HALF,
        z: (fromZ + toZ) * HALF,
      },
      roof.color,
    ),
  );
  for (const at of awningBulbs()) {
    batches.glass.add(bulb(at, GYM_AWNING.bulbs.radiusM, GYM_AWNING.bulbs.color));
  }
}

/** The machine hall: its rubber floor and the awning (the machines are `addMachines`' "hall" zone). */
export function addHall(batches: GymBatches, detail: GymDetail): void {
  addRubberFloor(batches, detail, GYM_HALL);
  addAwning(batches);
}
