import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";

import { ROOM_FPS } from "@/config/interiorRooms";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { roomAcceptsInput, useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";

import {
  createMoveKeys,
  moveActionOf,
  moveIntent,
  releaseLook,
  releaseMoveKeys,
  stepFloorWalk,
  stepKeyTurn,
  syncFloorMotion,
  walksWith,
  type FloorMotion,
  type RoomLook,
} from "../camera/fpsMath";
import { cancelTurn, stepPlayerTo, stopPlayer, type PlayerSim } from "../character/playerSim";
import { isWalkable, type NavGrid } from "../navigation/grid";

/** Where typing goes: keys pressed there are text, not steps. */
const TAKES_TEXT =
  "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='combobox']";

function typesText(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(TAKES_TEXT) !== null;
}

const LETTER_PREFIX = "Key";

/** Controls a key may be meant for (a voice command typed into a focused button, say). */
const CONTROLS =
  "a[href], button, summary, [role='button'], [role='link'], [role='menuitem'], [role='tab']";

/**
 * A letter key (W A S D) walks only while no control has the focus: a single-character shortcut
 * must not act on a focused button or link (WCAG 2.1.4). The arrows walk wherever the focus is.
 */
function letterOnControl(code: string, target: EventTarget | null): boolean {
  return (
    code.startsWith(LETTER_PREFIX) && target instanceof Element && target.closest(CONTROLS) !== null
  );
}

/**
 * Walking a room with the keyboard (docs/adr/0014): W A S D (or the up and down arrows) walk from
 * the view's heading, the left and right arrows turn it. Keys are read by their place
 * (`KeyboardEvent.code`), so the Turkish and every other layout walk the same.
 *
 * The keys are listened to on the document, so they work wherever the focus is, except in a text
 * field, the letters on a focused button or link (WCAG 2.1.4: the arrows still work there), with
 * Ctrl, Alt or Meta held (the browser's shortcuts), while a dialog rests the scene, or
 * while the room takes no commands. A key that walks stops a route walk in progress. The character
 * moves on the walkable floor of the room's grid and slides along what it bumps into.
 */
export function RoomKeyboardInput({
  sim,
  grid,
  look,
}: {
  sim: PlayerSim;
  grid: NavGrid;
  look: RoomLook;
}) {
  const [keys] = useState(createMoveKeys);
  const [motion] = useState((): FloorMotion => ({
    x: sim.follower.x,
    z: sim.follower.z,
    vx: 0,
    vz: 0,
  }));

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const onKey = (pressed: boolean) => (event: KeyboardEvent) => {
      const action = moveActionOf(event.code);
      if (action === null) return;
      if (pressed) {
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        if (event.defaultPrevented || typesText(event.target)) return;
        if (letterOnControl(event.code, event.target)) return;
        if (useSceneStore.getState().paused || !roomAcceptsInput(useRoomStore.getState())) return;
        // The arrows would scroll whatever scrolls; here they walk and turn.
        event.preventDefault();
      }
      keys[action] = pressed;
    };
    document.addEventListener("keydown", onKey(true), { signal });
    document.addEventListener("keyup", onKey(false), { signal });
    const release = () => releaseMoveKeys(keys);
    window.addEventListener("blur", release, { signal });
    document.addEventListener("visibilitychange", release, { signal });
    return () => {
      controller.abort();
      release();
    };
  }, [keys]);

  // Before the character's own step: a key walk replaces the route walk this very frame.
  useFrame((_, delta) => {
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    const { follower } = sim;
    const accepts = roomAcceptsInput(useRoomStore.getState()) && !useSceneStore.getState().paused;
    if (!accepts) {
      releaseMoveKeys(keys);
      syncFloorMotion(motion, follower.x, follower.z, true);
      return;
    }
    const walking = walksWith(keys);
    // The visitor turns or walks: the view is theirs again.
    if (walking || keys.turnLeft || keys.turnRight) {
      releaseLook(look);
      cancelTurn(sim);
    }
    stepKeyTurn(look, keys, ROOM_FPS.keyTurnDegPerS, dt);

    if (walking && follower.moving) stopPlayer(sim);
    if (follower.moving) {
      // A route walk (a tap, a toolbar button) owns the character until a key takes it over.
      syncFloorMotion(motion, follower.x, follower.z, true);
      return;
    }
    if (!walking && motion.vx === 0 && motion.vz === 0) return;
    // A placement may have moved the character since the last frame.
    syncFloorMotion(motion, follower.x, follower.z, false);
    const moved = stepFloorWalk(motion, moveIntent(keys), look.yaw, dt, ROOM_FPS.walk, (x, z) =>
      isWalkable(grid, { x, z }),
    );
    if (moved) stepPlayerTo(sim, motion.x, motion.z, look.yaw);
  }, FRAME_PRIORITY.roomKeys);

  return null;
}
