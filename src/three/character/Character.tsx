import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Group } from "three";

import { CHARACTER } from "@/config/character";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { GROUND_Y } from "@/config/world";

import { getProbe, publishPlayer, type SceneProbe } from "../core/probe";
import { useReducedMotion } from "../core/useReducedMotion";
import type { MaterialSet } from "../materials/createMaterialSet";
import { stepFollower } from "../movement/follower";
import type { MotionConfig } from "../movement/steering";
import { CharacterBeacon } from "./CharacterBeacon";
import { CharacterBody } from "./CharacterBody";
import { finishMotion, stepTurn, type PlayerSim } from "./playerSim";
import type { DayState } from "../world/timeOfDay";

export interface CharacterProps {
  sim: PlayerSim;
  materials: MaterialSet;
  /** How much larger than the model it is drawn (the square's far camera needs more than a room). */
  scale?: number;
  /** How it walks; a room is paced slower than the square. */
  motion?: MotionConfig;
  /**
   * Whether this character is the one on the screen: it then reports its position to the test
   * probe and gets the beacon that marks it from afar. The square's character stays mounted while
   * the visitor is in a room (docs/adr/0013) and is not the one then.
   */
  current?: boolean;
  /** The far-camera beacon (the square only: a room's camera is always close). */
  beacon?: boolean;
  /** The time of day, for the beacon at night. */
  day?: DayState;
}

/**
 * The player's character. Its frame callback runs before everything else that reads the position
 * (lower priority number first): it advances the walk in place (or the turn on the spot, towards a
 * door), then moves the group; under reduced motion a walk or a turn still under way is finished at
 * once. Nothing is
 * allocated per frame and no React state changes; the probe (read by end-to-end tests) is updated
 * by writing numbers into an existing object.
 */
export function Character({
  sim,
  materials,
  scale = CHARACTER.scale,
  motion = CHARACTER.motion,
  current = true,
  beacon = true,
  day,
}: CharacterProps) {
  const group = useRef<Group>(null);
  const reducedMotion = useReducedMotion();
  const probe = useRef<SceneProbe | null>(null);

  useEffect(() => {
    probe.current = getProbe();
    return () => {
      probe.current = null;
    };
  }, []);

  useFrame((_, delta) => {
    const follower = sim.follower;
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    // Only a route walk is stepped here: a key walk outdoors (SquareKeyboardInput, docs/adr/0019)
    // has already moved the character and set its speed, which the body's gait reads. Every way a
    // route walk ends (arriving, a stop, a jump) zeroes the speed itself.
    if (reducedMotion) finishMotion(sim);
    else if (follower.moving) stepFollower(follower, dt, motion);
    stepTurn(sim, dt);

    const node = group.current;
    if (node) {
      const { mount } = sim;
      if (mount) {
        // Seated: the seat (a swing carries it) says where the body is.
        node.position.copy(mount.position);
        node.quaternion.copy(mount.quaternion);
      } else {
        node.position.set(follower.x, GROUND_Y, follower.z);
        node.rotation.set(0, follower.yaw, 0);
      }
      // Inside a house (the door transition) the character is out of sight.
      node.visible = !sim.hidden;
    }
    if (current && probe.current) publishPlayer(probe.current, sim);
  }, FRAME_PRIORITY.character);

  return (
    <>
      <group
        ref={group}
        position={[sim.follower.x, GROUND_Y, sim.follower.z]}
        rotation={[0, sim.follower.yaw, 0]}
      >
        <CharacterBody sim={sim} materials={materials} scale={scale} />
      </group>
      {beacon ? <CharacterBeacon sim={sim} day={day} /> : null}
    </>
  );
}
