import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Vector3, type Group, type MeshBasicMaterial } from "three";

import { CAMERA } from "@/config/camera";
import { CHARACTER } from "@/config/character";
import { OCCLUDERS } from "@/config/occluders";
import { FRAME_PRIORITY } from "@/config/scene";
import { GROUND_Y } from "@/config/world";

import { followsWalk } from "../camera/canopyView";
import { getProbe, type SceneProbe } from "../core/probe";
import { useReducedMotion } from "../core/useReducedMotion";
import type { DayState } from "../world/timeOfDay";
import {
  beaconIdleFactors,
  beaconPresence,
  beaconPulse,
  beaconVisibility,
  metresPerPixel,
  screenHeightPx,
} from "./beaconMath";
import { hiddenShareStep, isHidden } from "./occlusion";
import type { PlayerSim } from "./playerSim";

const HALF = 1 / 2;
const DOWN_ANGLE = -Math.PI / 2;
const TRIANGLE_SEGMENTS = 3;
/** An equilateral triangle's inradius is half its circumradius: growing its edges by w grows the radius by 2w. */
const TRIANGLE_INRADIUS_RATIO = HALF;

// Module-level temporaries: nothing is allocated per frame.
const toCharacter = new Vector3();
const forward = new Vector3();
const middle = new Vector3();
const feet = new Vector3();

/**
 * A ring and a chevron of constant size on the screen that mark the character when the camera is
 * so far that it is only a few dozen pixels tall (a phone held upright, docs/adr/0012). Drawn in
 * pixel units and scaled by the metres one pixel covers at the character's depth; always facing the
 * camera; drawn through walls (the character may stand behind a house). Static under reduced
 * motion. It only shows below `CHARACTER.beacon.showBelowPx` of character height, so on a laptop
 * it is there only while the walking character is behind something (`OCCLUDERS`). At night (`day`) it
 * stays stronger while idle.
 */
export function CharacterBeacon({ sim, day }: { sim: PlayerSim; day?: DayState | undefined }) {
  const { beacon, body, scale } = CHARACTER;
  const reducedMotion = useReducedMotion();
  const group = useRef<Group>(null);
  const probe = useRef<SceneProbe | null>(null);
  // How moving the character is, eased (see `beaconPresence`): an idle beacon is faint and small.
  const presence = useRef(0);
  /** How far the mark of a character behind something has come in, 0..1. */
  const hidden = useRef(0);
  const characterHeightM = body.heightM * scale;

  // The ring and the chevron each have a material (R3F owns and disposes them); both are faded here.
  const ringPaint = useRef<MeshBasicMaterial>(null);
  const chevronPaint = useRef<MeshBasicMaterial>(null);
  const ringOutlinePaint = useRef<MeshBasicMaterial>(null);
  const chevronOutlinePaint = useRef<MeshBasicMaterial>(null);

  useEffect(() => {
    probe.current = getProbe();
    return () => {
      probe.current = null;
    };
  }, []);

  useFrame(({ camera, size, clock }, delta) => {
    const node = group.current;
    const ring = ringPaint.current;
    const chevron = chevronPaint.current;
    const ringOutline = ringOutlinePaint.current;
    const chevronOutline = chevronOutlinePaint.current;
    if (!node || !ring || !chevron || !ringOutline || !chevronOutline) return;

    camera.updateMatrixWorld();
    // A rider is carried up (the top of the wheel): the mark goes with it, not with its place on the ground.
    const baseY = sim.activity.kind === "riding" && sim.mount ? sim.mount.position.y : GROUND_Y;
    const middleY = baseY + characterHeightM * HALF;
    middle.set(sim.follower.x, middleY, sim.follower.z);
    camera.getWorldDirection(forward);
    const depth = toCharacter.copy(middle).sub(camera.position).dot(forward);
    const heightPx =
      depth > camera.near
        ? screenHeightPx(characterHeightM, depth, size.height, CAMERA.fovDeg)
        : Infinity;
    feet.set(sim.follower.x, baseY, sim.follower.z);
    const behind =
      followsWalk(sim.activity.kind) &&
      isHidden(feet, characterHeightM, camera.position, OCCLUDERS);
    hidden.current = hiddenShareStep(hidden.current, behind, delta);
    const share = sim.hidden ? 0 : Math.max(beaconVisibility(heightPx), hidden.current);
    node.visible = share > 0;
    if (probe.current) {
      const screen = probe.current.characterScreen;
      middle.project(camera);
      screen.x = (middle.x + 1) * HALF * size.width;
      screen.y = (1 - middle.y) * HALF * size.height;
      screen.heightPx = Number.isFinite(heightPx) ? heightPx : 0;
      screen.beacon = node.visible;
    }
    if (share === 0) return;

    presence.current = beaconPresence(presence.current, sim.follower.moving, delta, reducedMotion);
    const night = day?.live.night ?? 0;
    const idle = beaconIdleFactors(presence.current, night);
    const outlineFull =
      beacon.outline.opacity + (beacon.night.outlineOpacity - beacon.outline.opacity) * night;
    ring.opacity = beacon.opacity * share * idle.opacity;
    chevron.opacity = ring.opacity;
    ringOutline.opacity = outlineFull * share * idle.opacity;
    chevronOutline.opacity = ringOutline.opacity;
    node.position.set(sim.follower.x, middleY, sim.follower.z);
    node.quaternion.copy(camera.quaternion);
    node.scale.setScalar(
      metresPerPixel(depth, size.height, CAMERA.fovDeg) *
        beaconPulse(clock.elapsedTime, reducedMotion) *
        idle.scale,
    );
  }, FRAME_PRIORITY.labels);

  const inner = beacon.ringRadiusPx - beacon.ringWidthPx * HALF;
  const outer = beacon.ringRadiusPx + beacon.ringWidthPx * HALF;
  const chevronY = outer + beacon.chevronGapPx + beacon.chevronRadiusPx;
  const { outline } = beacon;
  return (
    <group ref={group} visible={false} renderOrder={beacon.renderOrder}>
      {/* The dark outlines come first and sit just below the amber shapes (contrast over pale paving). */}
      <mesh renderOrder={outline.renderOrder}>
        <ringGeometry
          args={[inner - outline.widthPx, outer + outline.widthPx, beacon.ringSegments]}
        />
        <meshBasicMaterial
          ref={ringOutlinePaint}
          color={outline.color}
          transparent
          opacity={outline.opacity}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, chevronY, 0]} renderOrder={outline.renderOrder}>
        <circleGeometry
          args={[
            beacon.chevronRadiusPx + outline.widthPx / TRIANGLE_INRADIUS_RATIO,
            TRIANGLE_SEGMENTS,
            DOWN_ANGLE,
          ]}
        />
        <meshBasicMaterial
          ref={chevronOutlinePaint}
          color={outline.color}
          transparent
          opacity={outline.opacity}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh renderOrder={beacon.renderOrder}>
        <ringGeometry args={[inner, outer, beacon.ringSegments]} />
        <meshBasicMaterial
          ref={ringPaint}
          color={beacon.color}
          transparent
          opacity={beacon.opacity}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, chevronY, 0]} renderOrder={beacon.renderOrder}>
        <circleGeometry args={[beacon.chevronRadiusPx, TRIANGLE_SEGMENTS, DOWN_ANGLE]} />
        <meshBasicMaterial
          ref={chevronPaint}
          color={beacon.color}
          transparent
          opacity={beacon.opacity}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
