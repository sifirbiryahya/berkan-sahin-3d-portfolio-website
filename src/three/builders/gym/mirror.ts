import type { BufferGeometry } from "three";

import { GYM_LIGHTS, GYM_MIRROR, GYM_PLATFORM } from "@/config/gym";
import { degToRad } from "@/lib/geometry";

import { placementMatrix } from "@/three/geometry/shapes";

import { bulb } from "../lunapark/parts";
import { bar } from "../playground/parts";
import type { GymBatches } from "./batches";
import { itemSink } from "./batches";
import { facePanel, paintedBox } from "./kit";

const HALF = 1 / 2;

/**
 * The big mirror: a polished panel in a steel frame, leaning back by `tiltDeg` (its glass then
 * reflects the sky of the scene's environment instead of the dark ground, so it reads as a mirror
 * from the arrival camera), facing south (+z) towards the stations, held by a leg behind each
 * of its posts. The glass is a single quad on the mirror batch (a metal that reflects the
 * environment: no extra render pass); the frame and the legs are black steel.
 */
export function addMirror(batches: GymBatches): void {
  const sink = itemSink(batches, GYM_MIRROR.item, GYM_PLATFORM.lift);
  const m = GYM_MIRROR;
  const centreY = m.bottomY + m.heightM * HALF;
  const { sizeM, depthM } = m.frame;
  const panel: BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    panel.push(
      paintedBox(
        { x: m.widthM, y: sizeM, z: depthM },
        { x: 0, y: centreY + side * (m.heightM * HALF - sizeM * HALF), z: 0 },
        m.frameColor,
      ),
      paintedBox(
        { x: sizeM, y: m.heightM - sizeM * 2, z: depthM },
        { x: side * (m.widthM * HALF - sizeM * HALF), y: centreY, z: 0 },
        m.frameColor,
      ),
    );
  }
  // The back of the panel, so it is closed seen from the side.
  panel.push(
    paintedBox(
      { x: m.widthM - sizeM * 2, y: m.heightM - sizeM * 2, z: depthM * m.backShare },
      { x: 0, y: centreY, z: -depthM * HALF + depthM * m.backShare * HALF },
      m.frameColor,
    ),
  );
  const glass = facePanel(
    m.widthM - sizeM * 2,
    m.heightM - sizeM * 2,
    { x: 0, y: centreY, z: m.glassLiftM },
    m.color,
  );
  // Lean the whole panel back about its bottom edge.
  const lean = placementMatrix({
    position: { x: 0, y: m.bottomY, z: 0 },
    rotation: { x: -degToRad(m.tiltDeg), y: 0, z: 0 },
  }).multiply(placementMatrix({ position: { x: 0, y: -m.bottomY, z: 0 } }));
  for (const part of panel) sink.paint(part.applyMatrix4(lean));
  sink.mirror(glass.applyMatrix4(lean));
  // A row of warm bulbs along the panel's top edge (they lean with it).
  const lights = GYM_LIGHTS.mirror;
  for (let i = 0; i < lights.count; i += 1) {
    const x = (i / (lights.count - 1) - HALF) * (m.widthM - sizeM * 2);
    const point = { x, y: m.bottomY + m.heightM + lights.liftM, z: depthM * HALF };
    sink.glass(bulb(point, GYM_LIGHTS.radiusM, GYM_LIGHTS.color).applyMatrix4(lean));
  }
  // A leg behind each post position: from the panel's back near its top down to the floor behind.
  const run = Math.sin(degToRad(m.tiltDeg)) * m.heightM;
  const topBack = { y: m.bottomY + Math.cos(degToRad(m.tiltDeg)) * m.heightM, z: -run - depthM };
  for (let i = 0; i < m.posts; i += 1) {
    const x = (i / (m.posts - 1) - HALF) * (m.widthM - m.postSizeM * 2);
    sink.paint(
      bar(
        { x, y: topBack.y - sizeM, z: topBack.z },
        { x, y: 0, z: topBack.z - m.legReachM },
        m.postSizeM,
        m.frameColor,
        false,
      ),
    );
  }
}
