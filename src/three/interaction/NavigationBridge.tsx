import { useFrame } from "@react-three/fiber";
import { useEffect } from "react";

import { FRAME_PRIORITY } from "@/config/scene";
import { highlightedHouse, useInteractionStore } from "@/store/interaction";
import { useNavigationStore, type NavigationEvent } from "@/store/navigation";

import { placePlayer, requestMove, stopPlayer, type PlayerSim } from "../character/playerSim";
import { getProbe } from "../core/probe";
import { useReducedMotion } from "../core/useReducedMotion";
import { getWorldGrid } from "../navigation/worldGrid";
import { doorExitPose } from "./spawn";
import { cameBackFromHouse, hasNewRequest, planWalk, type WalkPlan } from "./walkPlan";

/**
 * Connects the navigation machine (`store/navigation`) to the character:
 *
 * - a walk to a house or "home" (asked by a label, the bar or a click on a house) is planned here,
 *   when the machine files a new request;
 * - the moment the character stops walking while the machine says "moving" is the arrival;
 * - coming back from an interior page puts the character at the door it left by;
 * - under reduced motion nothing is walked: the character is placed at the goal at once.
 *
 * It also mirrors the phase and the lit house into the test probe.
 */
export function NavigationBridge({ sim }: { sim: PlayerSim }) {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    // An event raised from inside a store listener would reach the listeners after this one with a
    // stale (state, previous) pair: raise it right after the current update has finished.
    const later = (event: NavigationEvent) =>
      queueMicrotask(() => useNavigationStore.getState().dispatch(event));

    const carryOut = (plan: WalkPlan) => {
      if (plan.kind === "place") {
        placePlayer(sim, plan.point, plan.yawDeg);
        later({ type: "ARRIVED" });
      } else if (plan.kind === "walk" && !requestMove(sim, getWorldGrid(), plan.point)) {
        later({ type: "PATH_FAILED" });
      }
    };

    return useNavigationStore.subscribe((state, previous) => {
      if (hasNewRequest(state, previous)) carryOut(planWalk(state, reducedMotion));
      // A walk cancelled on the keyboard: the character stops where it stands.
      if (previous.phase === "moving" && state.phase === "idle" && sim.follower.moving) {
        stopPlayer(sim);
      }
      if (cameBackFromHouse(state, previous) && state.lastHouseId !== null) {
        const pose = doorExitPose(state.lastHouseId);
        placePlayer(sim, pose.point, pose.yawDeg);
      }
    });
  }, [sim, reducedMotion]);

  // The same state the test probe shows: the phase and the house that is lit.
  useEffect(() => {
    const probe = getProbe();
    probe.phase = useNavigationStore.getState().phase;
    const stopNavigation = useNavigationStore.subscribe(() => {
      probe.phase = useNavigationStore.getState().phase;
    });
    const stopInteraction = useInteractionStore.subscribe((state) => {
      probe.highlighted = highlightedHouse(state);
    });
    return () => {
      stopNavigation();
      stopInteraction();
    };
  }, []);

  // After the character moved this frame: a walk that ended is an arrival.
  useFrame(() => {
    const { phase, dispatch } = useNavigationStore.getState();
    if (phase === "moving" && !sim.follower.moving) dispatch({ type: "ARRIVED" });
  }, FRAME_PRIORITY.body);

  return null;
}
