import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Vector3, type Camera, type Group } from "three";

import { houseClickHeightM } from "@/config/navigation";
import { INTERACTION } from "@/config/interaction";
import { HOUSES, type HouseId } from "@/config/routes";
import { FRAME_PRIORITY } from "@/config/scene";
import { WORLD_HOUSES } from "@/config/world";
import { getLabelFrame, hideLabels, publishLabelFrame } from "@/store/labelScreen";

import { ANCHORS, houseGroupName } from "../builders/contract";
import { getProbe } from "../core/probe";
import { clampInPlace, writeScreen } from "./projectLabel";

const HALF = 1 / 2;

interface HouseAnchors {
  id: HouseId;
  /** Above the roof: where the label floats. */
  label: Vector3;
  /** The middle of the walls: a point inside the house a click test can aim at. */
  body: Vector3;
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

/**
 * Each frame, after the camera moved: where on the screen do the four house labels belong? The DOM
 * labels (`components/scene/HouseLabels`) read the answer through `store/labelScreen` and move
 * themselves, so React never re-renders for it (docs/adr/0009). The middle of every house's body is
 * published to the test probe, so a test can click a house without guessing coordinates.
 */
export function LabelProjector({ world }: { world: Group }) {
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
      found.push({ id: house.id, label: anchor.getWorldPosition(new Vector3()), body });
    }
    return found;
  }, [world]);

  // If this component goes away the labels must not stay frozen where they were.
  useEffect(() => hideLabels, []);

  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    const frame = getLabelFrame();
    const probe = getProbe();
    for (const anchor of anchors) {
      const { id } = anchor;
      const placement = frame[id];
      placement.visible = project(anchor.label, camera, size, placed);
      if (placement.visible) {
        clampInPlace(placed, size, INTERACTION.labels.edgeMarginPx);
        placement.x = placed.x;
        placement.y = placed.y;
      }
      const screen = probe.houseScreen[id];
      screen.visible = project(anchor.body, camera, size, placed);
      if (screen.visible) {
        screen.x = placed.x;
        screen.y = placed.y;
      }
    }
    publishLabelFrame();
  }, FRAME_PRIORITY.labels);

  return null;
}
