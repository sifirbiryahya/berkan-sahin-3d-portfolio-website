import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Vector3, type Camera, type Group } from "three";

import { houseClickHeightM } from "@/config/navigation";
import { HOUSES, type HouseId } from "@/config/routes";
import { FRAME_PRIORITY } from "@/config/scene";
import { GROUND_SAMPLES, WORLD_HOUSES, type GroundSampleName } from "@/config/world";
import { getLabelFrame, hideLabels, publishLabelFrame } from "@/store/labelScreen";

import { ANCHORS, houseGroupName } from "../builders/contract";
import { houseCorners } from "../camera/framing";
import { getProbe, type HouseScreen } from "../core/probe";
import { writeScreen } from "./projectLabel";

const HALF = 1 / 2;
const SAMPLE_NAMES = Object.keys(GROUND_SAMPLES) as GroundSampleName[];

interface HouseAnchors {
  id: HouseId;
  /** Above the roof: where the label floats. */
  label: Vector3;
  /** The middle of the walls: a point inside the house a click test can aim at. */
  body: Vector3;
  /** The corners of the house's box (ground and roof): the test probe publishes their screen box. */
  corners: Vector3[];
}

// Module-level temporaries: nothing is allocated per frame.
const cameraSpace = new Vector3();

/** Projects a world point; returns false when it is behind the camera. Writes pixels into `out`. */
function project(
  point: Vector3,
  camera: Camera,
  size: { width: number; height: number },
  out: { x: number; y: number },
): boolean {
  cameraSpace.copy(point).applyMatrix4(camera.matrixWorldInverse);
  // A camera looks down its own -z: a point at z >= 0 is behind it.
  if (cameraSpace.z >= 0) return false;
  cameraSpace.applyMatrix4(camera.projectionMatrix);
  writeScreen(cameraSpace, size, out);
  return true;
}

const placed = { x: 0, y: 0 };

/** The screen box around the corners of a house; the house counts as visible only if all are in front. */
function writeBounds(
  corners: readonly Vector3[],
  camera: Camera,
  size: { width: number; height: number },
  out: HouseScreen,
): void {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const corner of corners) {
    if (!project(corner, camera, size, placed)) return;
    left = Math.min(left, placed.x);
    right = Math.max(right, placed.x);
    top = Math.min(top, placed.y);
    bottom = Math.max(bottom, placed.y);
  }
  out.left = left;
  out.top = top;
  out.right = right;
  out.bottom = bottom;
}

/**
 * Each frame, after the camera moved: where on the screen do the four house labels belong? The DOM
 * labels (`components/scene/HouseLabels`) read the answer through `store/labelScreen` and move
 * themselves, so React never re-renders for it (docs/adr/0009). The middle of every house's body is
 * published to the test probe, with the named ground sample points, so a test can click a house or
 * the ground without guessing coordinates.
 */
export function LabelProjector({
  world,
  enabled = true,
}: {
  world: Group;
  /** False while a walkable room is shown: the plaques belong to the square (docs/adr/0013). */
  enabled?: boolean;
}) {
  const anchors = useMemo(() => {
    world.updateMatrixWorld(true);
    const found: HouseAnchors[] = [];
    for (const house of HOUSES) {
      const group = world.getObjectByName(houseGroupName(house.id));
      const anchor = group?.getObjectByName(ANCHORS.label);
      if (!anchor) continue;
      const body = new Vector3(
        WORLD_HOUSES[house.id].position.x,
        houseClickHeightM(house.id) * HALF,
        WORLD_HOUSES[house.id].position.z,
      );
      const corners = houseCorners(house.id).map(
        (corner) => new Vector3(corner.x, corner.y, corner.z),
      );
      found.push({ id: house.id, label: anchor.getWorldPosition(new Vector3()), body, corners });
    }
    return found;
  }, [world]);
  // The named ground points tests aim at, as vectors (built once).
  const samples = useMemo(
    () =>
      SAMPLE_NAMES.map((name) => {
        const { x, y, z } = GROUND_SAMPLES[name];
        return { name, point: new Vector3(x, y, z) };
      }),
    [],
  );

  // If this component goes away the labels must not stay frozen where they were.
  useEffect(() => hideLabels, []);
  // The plaques go when the square is hidden, and come back with the next frame of the square.
  useEffect(() => {
    if (!enabled) hideLabels();
  }, [enabled]);

  useFrame(({ camera, size }) => {
    if (!enabled) return;
    camera.updateMatrixWorld();
    const frame = getLabelFrame();
    const probe = getProbe();
    for (const anchor of anchors) {
      const { id } = anchor;
      const placement = frame[id];
      placement.visible = project(anchor.label, camera, size, placed);
      // (Not clamped to the screen here: the plaques keep themselves clear of the edges and of
      // each other in `HouseLabels`, which knows their size.)
      if (placement.visible) {
        placement.x = placed.x;
        placement.y = placed.y;
      }
      const screen = probe.houseScreen[id];
      screen.visible = project(anchor.body, camera, size, placed);
      if (screen.visible) {
        screen.x = placed.x;
        screen.y = placed.y;
      }
      writeBounds(anchor.corners, camera, size, screen);
    }
    for (const sample of samples) {
      const screen = probe.groundScreen[sample.name];
      screen.visible = project(sample.point, camera, size, placed);
      if (screen.visible) {
        screen.x = placed.x;
        screen.y = placed.y;
      }
    }
    publishLabelFrame();
  }, FRAME_PRIORITY.labels);

  return null;
}
