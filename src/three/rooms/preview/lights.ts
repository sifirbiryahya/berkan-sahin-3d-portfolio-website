import {
  DirectionalLight,
  HemisphereLight,
  PointLight,
  Vector3,
  type Group,
  type Object3D,
} from "three";

import { ROOM_RENDER, ROOM_SHELL, type RoomPreset } from "@/config/rooms";

import { ROOM_ANCHORS } from "@/three/builders/parts/room/kit";
import { roomSun, wallFrame } from "@/three/builders/roomLayout";

/** Every Object3D of a tree with this name. */
function anchorsOf(root: Object3D, name: string): Object3D[] {
  const found: Object3D[] = [];
  root.traverse((object) => {
    if (object.name === name) found.push(object);
  });
  return found;
}

/** The share of the lamp light an anchor asks for (a lantern close to a wall needs less). */
function anchorIntensity(anchor: Object3D): number {
  const value: unknown = anchor.userData.intensity;
  return typeof value === "number" ? value : 1;
}

/**
 * The lights of one room, from its preset: sky/ground fill, the sun through the first window (the
 * only big shadow map), a point light in every lantern and candle ("anchor:lamp") and a weak cool
 * fill at the window. The preset's exposure scales every intensity (the post-processing chain has
 * no exposure of its own). Offline rendering, so a handful of lights is fine here.
 */
export function createRoomLights(preset: RoomPreset, room: Group): Object3D[] {
  const { lighting } = preset;
  const exposure = lighting.exposure;
  const lights: Object3D[] = [];

  lights.push(
    new HemisphereLight(
      lighting.hemisphere.sky,
      lighting.hemisphere.ground,
      lighting.hemisphere.intensity * exposure,
    ),
  );

  const sun = roomSun(preset);
  if (sun) {
    const { shadow } = ROOM_RENDER;
    const light = new DirectionalLight(lighting.sun.color, lighting.sun.intensity * exposure);
    const target = new Vector3(sun.target.x, sun.target.y, sun.target.z);
    light.position
      .copy(target)
      .addScaledVector(new Vector3(sun.toward.x, sun.toward.y, sun.toward.z), shadow.sunDistance);
    light.target.position.copy(target);
    light.castShadow = true;
    light.shadow.mapSize.set(shadow.sunMap, shadow.sunMap);
    const camera = light.shadow.camera;
    camera.left = -shadow.sunSpan;
    camera.right = shadow.sunSpan;
    camera.top = shadow.sunSpan;
    camera.bottom = -shadow.sunSpan;
    camera.near = 0;
    camera.far = shadow.sunDepth;
    light.shadow.bias = shadow.bias;
    light.shadow.normalBias = shadow.normalBias;
    lights.push(light, light.target);

    // A weak cool light just inside the window, so daylight reaches the corners the sun misses.
    const frame = wallFrame(ROOM_SHELL, sun.wall);
    const fill = new PointLight(
      lighting.windowFill.color,
      lighting.windowFill.intensity * exposure,
      lighting.windowFill.distance,
    );
    fill.position.set(
      sun.target.x + frame.normal.x * shadow.fillOffset,
      sun.target.y,
      sun.target.z + frame.normal.z * shadow.fillOffset,
    );
    lights.push(fill);
  }

  anchorsOf(room, ROOM_ANCHORS.lamp).forEach((anchor, index) => {
    const lamp = new PointLight(
      lighting.lamp.color,
      lighting.lamp.intensity * exposure * anchorIntensity(anchor),
      lighting.lamp.distance,
      lighting.lamp.decay,
    );
    lamp.position.copy(anchor.position);
    if (index < lighting.shadowLamps) {
      lamp.castShadow = true;
      lamp.shadow.mapSize.set(ROOM_RENDER.shadow.lampMap, ROOM_RENDER.shadow.lampMap);
      lamp.shadow.camera.near = ROOM_RENDER.shadow.lampNear;
      lamp.shadow.bias = ROOM_RENDER.shadow.bias;
      lamp.shadow.normalBias = ROOM_RENDER.shadow.normalBias;
    }
    lights.push(lamp);
  });
  return lights;
}
