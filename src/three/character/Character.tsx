import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Group } from "three";

import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { GROUND_Y } from "@/config/world";

import { getProbe, publishPlayer, type SceneProbe } from "../core/probe";
import type { MaterialSet } from "../materials/createMaterialSet";
import { stepFollower } from "../movement/follower";
import { CharacterBeacon } from "./CharacterBeacon";
import { CharacterBody } from "./CharacterBody";
import { stepTurn, type PlayerSim } from "./playerSim";

/**
 * The player's character. Its frame callback runs before everything else that reads the position
 * (lower priority number first): it advances the walk in place (or the turn on the spot, towards a
 * door), then moves the group. Nothing is
 * allocated per frame and no React state changes; the probe (read by end-to-end tests) is updated
 * by writing numbers into an existing object.
 */
export function Character({ sim, materials }: { sim: PlayerSim; materials: MaterialSet }) {
  const group = useRef<Group>(null);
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
    stepFollower(follower, dt);
    stepTurn(sim, dt);

    const node = group.current;
    if (node) {
      node.position.set(follower.x, GROUND_Y, follower.z);
      node.rotation.y = follower.yaw;
      // Inside a house (the door transition) the character is out of sight.
      node.visible = !sim.hidden;
    }
    if (probe.current) publishPlayer(probe.current, sim);
  }, FRAME_PRIORITY.character);

  return (
    <>
      <group
        ref={group}
        position={[sim.follower.x, GROUND_Y, sim.follower.z]}
        rotation={[0, sim.follower.yaw, 0]}
      >
        <CharacterBody sim={sim} materials={materials} />
      </group>
      <CharacterBeacon sim={sim} />
    </>
  );
}
