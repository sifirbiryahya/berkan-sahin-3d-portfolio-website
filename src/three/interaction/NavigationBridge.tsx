import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";

import { FRAME_PRIORITY } from "@/config/scene";
import { TRANSITION } from "@/config/transition";
import { highlightedHouse, useInteractionStore } from "@/store/interaction";
import { useNavigationStore, type NavigationEvent } from "@/store/navigation";
import { sceneLife, useSceneStore } from "@/store/scene";

import { startGesture } from "../character/gesture";
import {
  moveOrPlace,
  leaveApparatus,
  placePlayer,
  requestMove,
  setPlayerHidden,
  stopPlayer,
  turnPlayerTo,
  walkStraight,
  type PlayerSim,
} from "../character/playerSim";
import { getProbe } from "../core/probe";
import { useReducedMotion } from "../core/useReducedMotion";
import { getWorldGrid } from "../navigation/worldGrid";
import {
  FRESH_FLAGS,
  characterAction,
  sceneReadyForReveal,
  type CharacterFlags,
} from "../transition/choreography";
import { doorCloseYawDeg, doorExitPose, doorwayPose } from "./spawn";
import {
  handedOverGroundPoint,
  hasNewRequest,
  mustReturnToDoor,
  planWalk,
  type WalkPlan,
} from "./walkPlan";

/** The one-shot steps already taken in the sequence that is running, and the frames waited. */
interface Choreography {
  seqId: number;
  flags: CharacterFlags;
  framesWaited: number;
}

/**
 * Connects the navigation machine (`store/navigation`) to the character (docs/adr/0009, 0010):
 *
 * - a walk to a house or "home" (asked by a label, the bar or a click on a house) is planned here,
 *   when the machine files a new request;
 * - the moment the character stops walking while the machine says "moving" is the arrival;
 * - the door transition: through the door at the start of the entry, into the doorway, out of it at
 *   the end of the exit, the turn to the open door and the push that shuts it, and the signal that
 *   the square is rendering again once enough frames have really been drawn;
 * - under reduced motion nothing is walked: the character is placed at the goal at once.
 *
 * It also mirrors the phase and the lit house into the test probe.
 */
export function NavigationBridge({
  sim,
  squareShown = true,
}: {
  sim: PlayerSim;
  /**
   * False while a walkable room is on the screen (docs/adr/0013): frames drawn then are not frames
   * of the square, and must not count towards "the square is rendering again".
   */
  squareShown?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const shown = useRef(squareShown);
  useEffect(() => {
    shown.current = squareShown;
  }, [squareShown]);
  const choreography = useRef<Choreography>({
    seqId: 0,
    flags: { ...FRESH_FLAGS },
    framesWaited: 0,
  });

  useEffect(() => {
    // An event raised from inside a store listener would reach the listeners after this one with a
    // stale (state, previous) pair: raise it right after the current update has finished.
    const later = (event: NavigationEvent) =>
      queueMicrotask(() => useNavigationStore.getState().dispatch(event));

    const carryOut = (plan: WalkPlan) => {
      if (plan.kind === "place") {
        placePlayer(sim, plan.point, plan.yawDeg);
        later({ type: "ARRIVED" });
      } else if (plan.kind === "walk") {
        // Off the slide or the bars first, so the walk starts on the ground at the route's exit.
        leaveApparatus(sim);
        if (!requestMove(sim, getWorldGrid(), plan.point)) later({ type: "PATH_FAILED" });
      }
    };

    return useNavigationStore.subscribe((state, previous) => {
      if (hasNewRequest(state, previous)) carryOut(planWalk(state, reducedMotion));

      // A ground click made during the exit: the exit just ended, so plan that walk now, the way the
      // input would have planned it on the click.
      const handedOver = handedOverGroundPoint(state, previous);
      if (handedOver !== null && !moveOrPlace(sim, getWorldGrid(), handedOver, reducedMotion)) {
        later({ type: "PATH_FAILED" });
      }

      // A walk cancelled on the keyboard, or cut short by a page change: the character stops.
      const stopped =
        (previous.phase === "moving" && state.phase === "idle") || state.phase === "inside";
      if (stopped && sim.follower.moving) stopPlayer(sim);

      // The exit is waiting for the scene: the character is in the doorway, out of sight, and the
      // camera is at the door (the driver holds the dolly) before the first frame is drawn.
      const waiting = state.sequence?.stage === "waiting" && state.phase === "exiting";
      if (waiting && previous.sequence?.stage !== "waiting" && state.targetHouseId !== null) {
        const pose = doorwayPose(state.targetHouseId);
        placePlayer(sim, pose.point, pose.yawDeg);
        setPlayerHidden(sim, true);
      }

      // An entry that never happened (the page did not come): back in front of the door, visible.
      if (mustReturnToDoor(state, previous, sim.hidden) && state.lastHouseId !== null) {
        const pose = doorExitPose(state.lastHouseId);
        placePlayer(sim, pose.point, pose.yawDeg);
        setPlayerHidden(sim, false);
      }
    });
  }, [sim, reducedMotion]);

  // The same state the test probe shows: the phase, the sequence and the house that is lit.
  useEffect(() => {
    const probe = getProbe();
    const mirror = () => {
      const { phase, sequence, queued } = useNavigationStore.getState();
      probe.phase = phase;
      probe.sequence = sequence === null ? null : { kind: sequence.kind, stage: sequence.stage };
      probe.queued = queued === null ? null : queued.kind;
    };
    mirror();
    const stopNavigation = useNavigationStore.subscribe(mirror);
    const stopInteraction = useInteractionStore.subscribe((state) => {
      probe.highlighted = highlightedHouse(state);
    });
    return () => {
      stopNavigation();
      stopInteraction();
    };
  }, []);

  // After the character moved this frame: arrivals, and the steps of the door transition.
  useFrame(() => {
    const navigation = useNavigationStore.getState();
    const { phase, sequence, targetHouseId, dispatch } = navigation;
    if (phase === "moving" && !sim.follower.moving) dispatch({ type: "ARRIVED" });
    if (sequence === null || targetHouseId === null) {
      choreography.current.framesWaited = 0;
      return;
    }

    const state = choreography.current;
    if (state.seqId !== sequence.seqId) {
      state.seqId = sequence.seqId;
      state.flags = { ...FRESH_FLAGS };
      state.framesWaited = 0;
    }
    const now = performance.now();

    const action = characterAction(
      sequence,
      now,
      state.flags,
      sim.follower.moving,
      sim.turnTo !== null,
    );
    if (action === "walkIn") {
      walkStraight(sim, doorwayPose(targetHouseId).point);
      state.flags.walkedIn = true;
    } else if (action === "hide") {
      setPlayerHidden(sim, true);
      state.flags.walkedIn = true;
      state.flags.hidden = true;
    } else if (action === "emerge") {
      setPlayerHidden(sim, false);
      walkStraight(sim, doorExitPose(targetHouseId).point);
      state.flags.emerged = true;
    } else if (action === "placeOut") {
      const pose = doorExitPose(targetHouseId);
      placePlayer(sim, pose.point, pose.yawDeg);
      setPlayerHidden(sim, false);
      state.flags.emerged = true;
    } else if (action === "turnToDoor") {
      turnPlayerTo(sim, doorCloseYawDeg(targetHouseId));
      state.flags.turnedAtMs = now;
    } else if (action === "closeDoor") {
      startGesture(sim.gesture, "closeDoor", now, TRANSITION.exit.closeDoorMs);
      state.flags.closedAtMs = now;
    } else if (action === "done") {
      // The door is shut: the character turns back to the plaza as the exit ends (and idles).
      if (!sequence.reduced) turnPlayerTo(sim, doorExitPose(targetHouseId).yawDeg);
      dispatch({ type: "SEQUENCE_DONE", seqId: sequence.seqId, atMs: now });
    }

    // Count the frames that really rendered while the exit waits for the scene.
    state.framesWaited = sequence.stage === "waiting" && shown.current ? state.framesWaited + 1 : 0;
    if (sceneReadyForReveal(sequence, sceneLife(useSceneStore.getState()), state.framesWaited)) {
      dispatch({ type: "SCENE_READY", atMs: now });
    }
  }, FRAME_PRIORITY.body);

  return null;
}
