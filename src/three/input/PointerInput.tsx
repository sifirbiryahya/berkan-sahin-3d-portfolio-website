import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { Raycaster, Vector2 } from "three";

import { CHARACTER } from "@/config/character";
import { INTERACTION } from "@/config/interaction";
import { CLICK_VOLUMES } from "@/config/navigation";
import type { HouseId } from "@/config/routes";
import type { SquareTarget } from "@/config/squareLife";
import { GROUND_Y, SEA_LEVEL } from "@/config/world";
import { prefersReducedMotion } from "@/lib/reducedMotion";
import { useBalloonGameStore } from "@/store/balloonGame";
import { useInteractionStore } from "@/store/interaction";
import { canWalk, useNavigationStore } from "@/store/navigation";

import { leaveApparatus, moveOrPlace, type PlayerSim } from "../character/playerSim";
import {
  endActivity,
  leaveStation,
  isExercisingAt,
  squareClickVolumes,
  standUp,
  refused,
  visit,
  type SquareLife,
} from "../life/squareLife";
import { pickBalloon } from "../games/balloonWall";
import { driveVehicleTo } from "../life/driving";
import { isOnArenaFloor } from "../vehicles/arena/bumperArena";
import { whenIdle } from "../core/whenIdle";
import { getWorldGrid } from "../navigation/worldGrid";
import { isLandClick } from "./boatClick";
import { intersectGroundPlane, pointerToNdc } from "./groundPick";
import { pickTarget, type PickResult } from "./pickVolumes";
import {
  decideCommand,
  hoverTarget,
  hoversTarget,
  isPlainLeftClick,
  decideAtStall,
  decideInArena,
} from "./command";
import { TapTracker, isTouchLike } from "./tap";

// Reused by every event: nothing is created per pointer move or click.
const raycaster = new Raycaster();
const pointer = new Vector2();

/** A mouse click may take as long as it likes but must not turn into a drag. */
const MOUSE_CLICK_LIMITS = {
  maxDurationMs: Infinity,
  longPressMaxMs: Infinity,
  maxMovePx: INTERACTION.tap.maxMovePx,
};

const CURSOR_HOUSE = "pointer";
const CURSOR_DEFAULT = "";

/**
 * Everything the pointer does on the canvas (docs/adr/0009):
 *
 * - right click = walk there, or to the door of the
 *   house clicked; the browser's context menu is suppressed on the canvas only;
 * - left click = enter the house clicked (the ground does nothing, as in stage 5);
 * - tap with a finger or pen = the same as a right click (nothing else would walk on a phone). A press
 *   that stays put for up to `INTERACTION.tap.longPressMaxMs` counts as a tap; a second finger
 *   landing makes it a pinch (the camera rig zooms) and no tap;
 * - moving the mouse over a house lights it up and turns the cursor into a pointer;
 * - a click (left or right) or a tap on a seat or an animal walks there to sit, swing or pet it
 *   (stage 11); the cursor is a pointer over them too;
 * - while the character drives the boat (stage 12E), a click or tap on the water sends the boat
 *   there by itself (a plain left click too: the sea has no other meaning); a click on a house, on
 *   another thing or on land gets the character off the boat first and then does what it always does;
 * - while it drives a bumper car (stage 18) the same goes for the arena's floor;
 * - while it plays the balloon game (stage 18) a click on the board throws a dart;
 * - while the exit sequence is still running the same clicks are queued in the machine and carried
 *   out when it ends (the character cannot walk before then).
 *
 * A click is a ray through the camera met with the houses, the fountain and the ground by plain
 * maths (no scene raycast), so a house answers with its id and the ground with a point. The
 * element's CSS box is used for the coordinates, so the result is right at any device pixel ratio
 * or page zoom.
 */
export function PointerInput({
  sim,
  life,
  enabled = true,
}: {
  sim: PlayerSim;
  /** The seats and animals of the square (their click volumes, and the visit when clicked). */
  life: SquareLife;
  /** False while a walkable room is shown: the room has its own input (docs/adr/0013). */
  enabled?: boolean;
}) {
  const gl = useThree((state) => state.gl);
  const getState = useThree((state) => state.get);

  // Build the navigation grid while the browser is idle, so the first click does not pay for it.
  useEffect(() => {
    const cancel = whenIdle(() => void getWorldGrid());
    return cancel;
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    const canvas = gl.domElement;
    const controller = new AbortController();
    const { signal } = controller;

    const pick = (clientX: number, clientY: number): PickResult | null => {
      const ndc = pointerToNdc(clientX, clientY, canvas.getBoundingClientRect());
      if (ndc === null) return null;
      // The camera moves in the frame loop; its world matrix is only as fresh as the last render.
      const { camera } = getState();
      camera.updateMatrixWorld();
      pointer.set(ndc.x, ndc.y);
      raycaster.setFromCamera(pointer, camera);
      return pickTarget(
        raycaster.ray.origin,
        raycaster.ray.direction,
        GROUND_Y,
        CHARACTER.input.maxPickDistanceM,
        [...CLICK_VOLUMES, ...squareClickVolumes(life)],
      );
    };

    /** The balloon the pointer's ray goes through while the character plays (`pickBalloon`). */
    const balloonUnderRay = () =>
      pickBalloon(
        life.balloons,
        useBalloonGameStore.getState().game.popped,
        raycaster.ray.origin,
        raycaster.ray.direction,
      );

    /** A click or tap at the balloon stall (`decideAtStall`). Returns true when it was dealt with. */
    const commandAtStall = (): boolean => {
      const { game, shoot } = useBalloonGameStore.getState();
      const balloon = balloonUnderRay();
      const click = decideAtStall(balloon !== null, game.phase === "playing");
      if (click === "act") shoot(balloon === "miss" ? null : balloon);
      return click !== "leave";
    };

    /**
     * A click or tap while driving a bumper car (`decideInArena`; the ray is met with the ground
     * itself: the arena is a click volume, and so may be what stands behind it). Returns true when it
     * was dealt with, false when the character got off and the click goes on as an ordinary one.
     */
    const commandInArena = (result: PickResult | null): boolean => {
      if (!canWalk(useNavigationStore.getState().phase)) return true;
      const floor = intersectGroundPlane(
        raycaster.ray.origin,
        raycaster.ray.direction,
        GROUND_Y,
        CHARACTER.input.maxPickDistanceM,
      );
      const onFloor = floor !== null && isOnArenaFloor(floor.x, floor.z);
      const ownCar = result?.kind === "target" && isDriven(result.target);
      const click = decideInArena(result, onFloor, ownCar);
      if (click === "act" && floor !== null && driveVehicleTo(sim, life, floor.x, floor.z)) {
        useInteractionStore.getState().dismissHint();
      }
      if (click === "leave") endActivity(sim, life, prefersReducedMotion());
      return click !== "leave";
    };

    /** Is the target the vehicle being driven? */
    const isDriven = (target: SquareTarget): boolean =>
      target.kind === "vehicle" &&
      sim.activity.kind === "driving" &&
      sim.activity.vehicleId === target.vehicleId;

    /**
     * A click or tap while driving the boat. Returns true when it was dealt with (the boat was sent
     * to a point on the water, or the click was of no use); false when the character got off and
     * the click goes on as an ordinary one: a house, another thing, or the land (the pier's deck, the
     * shore) get the character off the boat the way a house does (`endActivity`: the boat is
     * moored and the character stands at the boarding point, where the walk then starts).
     */
    const commandAtSea = (result: PickResult | null): boolean => {
      if (result === null || !canWalk(useNavigationStore.getState().phase)) return true;
      if (result.kind === "ground" && !isLandClick(getWorldGrid(), result.point)) {
        // The water: the ray meets the sea's surface (a little below the ground plane the pick used).
        const sea = intersectGroundPlane(
          raycaster.ray.origin,
          raycaster.ray.direction,
          SEA_LEVEL,
          CHARACTER.input.maxPickDistanceM,
        );
        if (sea !== null && driveVehicleTo(sim, life, sea.x, sea.z)) {
          useInteractionStore.getState().dismissHint();
        }
        return true;
      }
      // The boat itself: nothing to do. A house, another thing or the land: off the boat first.
      if (result.kind === "target" && isDriven(result.target)) return true;
      endActivity(sim, life, prefersReducedMotion());
      return false;
    };

    /** Carries out what a click or tap asks for (the decision itself is `decideCommand`). */
    const command = (result: PickResult | null, allowGround: boolean) => {
      if (sim.activity.kind === "playing" && commandAtStall()) return;
      // A thing that cannot be used now: the visitor is told so, and stays with what it was doing.
      if (
        result?.kind === "target" &&
        canWalk(useNavigationStore.getState().phase) &&
        refused(life, result.target, prefersReducedMotion())
      ) {
        return;
      }
      if (sim.activity.kind === "driving") {
        const dealtWith =
          sim.activity.vehicleId === "boat" ? commandAtSea(result) : commandInArena(result);
        if (dealtWith) return;
      }
      const navigation = useNavigationStore.getState();
      const decided = decideCommand(result, navigation.phase, allowGround);
      // A click that asks for nothing (the sky, a ground click that may not walk) leaves the rider be.
      if (decided === null) return;
      if (sim.activity.kind === "riding") {
        // The ride being ridden: nothing to do (as the boat while driving it).
        if (
          decided.kind === "visit" &&
          decided.target.kind === "ride" &&
          decided.target.rideId === sim.activity.rideId
        ) {
          return;
        }
        // Off a ride of the fun fair first (it may be high up): the character stands at its boarding
        // point and the new walk starts there; the ride stops by itself, empty.
        leaveApparatus(sim);
      }
      // A click on the station in use: the exercise goes on.
      if (decided.kind === "visit" && isExercisingAt(sim, decided.target)) return;
      // Off a gym station step by step (the weight goes back, the character stands up); the click is
      // carried out when it stands on the ground again.
      if (leaveStation(sim, prefersReducedMotion(), () => command(result, allowGround))) return;
      // Off the slide, the bars or a gym station first: the new walk then starts on the ground (at the
      // route's exit, or where it stood before the station), not from a point half way up or inside
      // the equipment (which the end of the activity would move it away from).
      if (sim.activity.kind === "using" || sim.activity.kind === "exercising") {
        standUp(sim, life, prefersReducedMotion());
      }
      if (decided.kind === "queue") {
        useInteractionStore.getState().dismissHint();
        navigation.dispatch({ type: "QUEUE_REQUEST", request: decided.request });
      } else if (decided.kind === "enter") {
        useInteractionStore.getState().dismissHint();
        navigation.dispatch({ type: "NAV_CLICKED", houseId: decided.houseId });
      } else if (decided.kind === "visit") {
        // An ordinary walk for the navigation machine; the activity starts on arrival.
        if (visit(sim, life, decided.target, getWorldGrid(), prefersReducedMotion())) {
          useInteractionStore.getState().dismissHint();
          navigation.dispatch({ type: "CLICK_GROUND" });
        }
      } else if (moveOrPlace(sim, getWorldGrid(), decided.point, prefersReducedMotion())) {
        useInteractionStore.getState().dismissHint();
        navigation.dispatch({ type: "CLICK_GROUND" });
      }
    };

    const taps = new TapTracker();
    let lastType = "mouse";

    canvas.addEventListener(
      "contextmenu",
      (event: MouseEvent) => {
        event.preventDefault();
        // The Menu key (or Shift+F10) sends a contextmenu with no pointer behind it: not a command.
        if (event.button === 0 && event.detail === 0) return;
        // After a finger the tap has already given the command; the long press only repeats it.
        if (isTouchLike(lastType)) return;
        command(pick(event.clientX, event.clientY), true);
      },
      { signal },
    );

    canvas.addEventListener(
      "pointerdown",
      (event: PointerEvent) => {
        lastType = event.pointerType;
        // A primary pointer starts fresh: a lost pointerup (a mouse button released outside the
        // window, a touch id that never ended) must not spoil the next contact, whatever its type.
        taps.down(event.pointerId, event.clientX, event.clientY, event.timeStamp, event.isPrimary);
      },
      { signal },
    );

    canvas.addEventListener(
      "pointerup",
      (event: PointerEvent) => {
        const touch = isTouchLike(event.pointerType);
        const kind = taps.up(
          event.pointerId,
          event.clientX,
          event.clientY,
          event.timeStamp,
          touch ? INTERACTION.tap : MOUSE_CLICK_LIMITS,
        );
        if (kind === null) return;
        // A finger: tap (or a still long press) = walk. A mouse's left click: only a house answers
        // (a control-click is a right click, handled by contextmenu).
        if (touch) command(pick(event.clientX, event.clientY), true);
        else if (isPlainLeftClick(event)) command(pick(event.clientX, event.clientY), false);
      },
      { signal },
    );

    canvas.addEventListener(
      "pointercancel",
      (event: PointerEvent) => taps.cancel(event.pointerId),
      { signal },
    );

    // The window lost the pointers (a tab switch, an alert, a system gesture): no contact survives that.
    const forgetContacts = () => taps.reset();
    window.addEventListener("blur", forgetContacts, { signal });
    document.addEventListener("visibilitychange", forgetContacts, { signal });

    // Hover: at most one pick per frame, for the mouse only (a finger does not hover).
    const queued = { x: 0, y: 0 };
    let hasQueued = false;
    let frame = 0;
    const setHover = (houseId: HouseId | null, onTarget = false) => {
      useInteractionStore.getState().setHovered(houseId);
      canvas.style.cursor = houseId === null && !onTarget ? CURSOR_DEFAULT : CURSOR_HOUSE;
    };
    const flushHover = () => {
      frame = 0;
      if (!hasQueued) return;
      hasQueued = false;
      const result = pick(queued.x, queued.y);
      const { phase } = useNavigationStore.getState();
      if (sim.activity.kind === "playing") {
        setHover(null, typeof balloonUnderRay() === "number");
        return;
      }
      setHover(hoverTarget(result, phase), hoversTarget(result, phase));
    };
    canvas.addEventListener(
      "pointermove",
      (event: PointerEvent) => {
        if (isTouchLike(event.pointerType)) return;
        queued.x = event.clientX;
        queued.y = event.clientY;
        hasQueued = true;
        if (frame === 0) frame = requestAnimationFrame(flushHover);
      },
      { signal },
    );
    canvas.addEventListener(
      "pointerleave",
      () => {
        hasQueued = false;
        setHover(null);
      },
      { signal },
    );

    return () => {
      controller.abort();
      if (frame !== 0) cancelAnimationFrame(frame);
      canvas.style.cursor = CURSOR_DEFAULT;
      useInteractionStore.getState().setHovered(null);
    };
  }, [gl, getState, sim, life, enabled]);

  return null;
}
