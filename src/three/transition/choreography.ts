import { TRANSITION } from "@/config/transition";
import type { SceneLife } from "@/store/scene";
import type { Sequence } from "@/store/navigation";
import { doneDueMs, isDue } from "@/store/sequence";

/**
 * What the character does during the door transition, as pure decisions (docs/adr/0010). The
 * bridge asks every frame; each answer is acted on once and recorded in the flags, so the same
 * sequence never repeats a step. Time is the wall clock; the walking itself is the follower's.
 *
 * Exit, in order: emerge from the doorway and walk out; turn to the open door; push it shut (the
 * door swings shut during the gesture, see `doorMotion`); done. Under reduced motion none of that
 * is played: the character is placed in front of the door and the door shuts when the exit ends.
 */

/** Steps already taken in the current sequence. */
export interface CharacterFlags {
  /** Entry: the walk through the door has begun. */
  walkedIn: boolean;
  /** Entry: the character has disappeared into the doorway. */
  hidden: boolean;
  /** Exit: the character has come out of the doorway. */
  emerged: boolean;
  /** Exit: when it began to turn to the open door (null before). */
  turnedAtMs: number | null;
  /** Exit: when it began to push the door shut (null before). */
  closedAtMs: number | null;
}

export const FRESH_FLAGS: Readonly<CharacterFlags> = Object.freeze({
  walkedIn: false,
  hidden: false,
  emerged: false,
  turnedAtMs: null,
  closedAtMs: null,
});

export type CharacterAction =
  /** Entry: start walking through the door. */
  | "walkIn"
  /** Entry: gone (walked in, or at once under reduced motion). */
  | "hide"
  /** Exit: appear in the doorway and walk out. */
  | "emerge"
  /** Exit under reduced motion: appear in front of the door at once. */
  | "placeOut"
  /** Exit: it has walked out and stopped: turn to face the open door. */
  | "turnToDoor"
  /** Exit: it faces the door: push it shut (the gesture; the door swings shut during it). */
  | "closeDoor"
  /** Exit: the door is shut and the time is up: the sequence may end (the character turns back). */
  | "done"
  | null;

/**
 * @param walking the follower is still walking (the exit waits for it to stop)
 * @param turning the character is still turning on the spot (`sim.turnTo !== null`): the push
 *   waits for the turn to finish, however long a half turn takes at the current frame rate.
 */
export function characterAction(
  sequence: Sequence | null,
  nowMs: number,
  flags: CharacterFlags,
  walking: boolean,
  turning = false,
): CharacterAction {
  if (sequence === null) return null;

  if (sequence.kind === "enter") {
    if (sequence.stage !== "run" && sequence.stage !== "committed") return null;
    if (!flags.walkedIn) return sequence.reduced ? "hide" : "walkIn";
    return flags.hidden || walking ? null : "hide";
  }

  if (sequence.stage !== "reveal" || sequence.revealAtMs === null) return null;
  const revealAt = sequence.revealAtMs;
  if (sequence.reduced) {
    if (!flags.emerged) return "placeOut";
    return isDue(revealAt, doneDueMs(sequence), nowMs) ? "done" : null;
  }
  if (!flags.emerged) {
    return isDue(revealAt, TRANSITION.exit.doorGateMs, nowMs) ? "emerge" : null;
  }
  if (walking) return null;
  if (flags.turnedAtMs === null) return "turnToDoor";
  if (flags.closedAtMs === null) {
    if (turning) return null;
    return isDue(flags.turnedAtMs, TRANSITION.exit.turnToDoorMs, nowMs) ? "closeDoor" : null;
  }
  const closed = isDue(flags.closedAtMs, TRANSITION.exit.closeDoorMs, nowMs);
  return closed && isDue(revealAt, doneDueMs(sequence), nowMs) ? "done" : null;
}

/**
 * Should the machine be told that the square is rendering again? Only while the exit waits for the
 * scene, the scene can run, and enough frames have really been drawn with the right pose (so the
 * light never lifts onto a stale frame from before the canvas was paused).
 */
export function sceneReadyForReveal(
  sequence: Sequence | null,
  life: SceneLife,
  framesRendered: number,
): boolean {
  return (
    sequence !== null &&
    sequence.kind === "exit" &&
    sequence.stage === "waiting" &&
    life === "ready" &&
    framesRendered >= TRANSITION.readyFrames
  );
}
