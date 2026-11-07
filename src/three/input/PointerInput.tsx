import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { Raycaster, Vector2 } from "three";

import { CHARACTER } from "@/config/character";
import { INTERACTION } from "@/config/interaction";
import { CLICK_VOLUMES } from "@/config/navigation";
import type { HouseId } from "@/config/routes";
import { GROUND_Y } from "@/config/world";
import { prefersReducedMotion } from "@/lib/reducedMotion";
import { useInteractionStore } from "@/store/interaction";
import { useNavigationStore } from "@/store/navigation";

import { moveOrPlace, type PlayerSim } from "../character/playerSim";
import { getWorldGrid } from "../navigation/worldGrid";
import { pointerToNdc } from "./groundPick";
import { pickTarget, type PickResult } from "./pickVolumes";
import { decideCommand, hoverTarget, isPlainLeftClick } from "./command";
import { TapTracker, isTouchLike } from "./tap";

/** Runs `task` when the browser is idle (soon after, where `requestIdleCallback` is missing). */
function whenIdle(task: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(task);
    return () => window.cancelIdleCallback(handle);
  }
  const timer = setTimeout(task, CHARACTER.input.idleFallbackMs);
  return () => clearTimeout(timer);
}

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
 * - while the exit sequence is still running the same clicks are queued in the machine and carried
 *   out when it ends (the character cannot walk before then).
 *
 * A click is a ray through the camera met with the houses, the fountain and the ground by plain
 * maths (no scene raycast), so a house answers with its id and the ground with a point. The
 * element's CSS box is used for the coordinates, so the result is right at any device pixel ratio
 * or page zoom.
 */
export function PointerInput({ sim }: { sim: PlayerSim }) {
  const gl = useThree((state) => state.gl);
  const getState = useThree((state) => state.get);

  // Build the navigation grid while the browser is idle, so the first click does not pay for it.
  useEffect(() => {
    const cancel = whenIdle(() => void getWorldGrid());
    return cancel;
  }, []);

  useEffect(() => {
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
        CLICK_VOLUMES,
      );
    };

    /** Carries out what a click or tap asks for (the decision itself is `decideCommand`). */
    const command = (result: PickResult | null, allowGround: boolean) => {
      const navigation = useNavigationStore.getState();
      const decided = decideCommand(result, navigation.phase, allowGround);
      if (decided === null) return;
      if (decided.kind === "queue") {
        useInteractionStore.getState().dismissHint();
        navigation.dispatch({ type: "QUEUE_REQUEST", request: decided.request });
      } else if (decided.kind === "enter") {
        useInteractionStore.getState().dismissHint();
        navigation.dispatch({ type: "NAV_CLICKED", houseId: decided.houseId });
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
    const setHover = (houseId: HouseId | null) => {
      useInteractionStore.getState().setHovered(houseId);
      canvas.style.cursor = houseId === null ? CURSOR_DEFAULT : CURSOR_HOUSE;
    };
    const flushHover = () => {
      frame = 0;
      if (!hasQueued) return;
      hasQueued = false;
      setHover(hoverTarget(pick(queued.x, queued.y), useNavigationStore.getState().phase));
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
  }, [gl, getState, sim]);

  return null;
}
