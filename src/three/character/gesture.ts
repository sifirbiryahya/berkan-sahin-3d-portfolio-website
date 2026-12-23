import { CHARACTER } from "@/config/character";

/**
 * A gesture the character plays on the spot (pure data and clock arithmetic, no three types). Time
 * is the wall clock (`performance.now()`), like the door choreography that starts it.
 */

export type GestureKind = "closeDoor" | "throw";

export interface GestureState {
  /** What is (or was last) being played; null when nothing has been started since the last reset. */
  kind: GestureKind | null;
  startedAtMs: number;
  durationMs: number;
}

export function createGestureState(): GestureState {
  return { kind: null, startedAtMs: 0, durationMs: 0 };
}

/** Starts a gesture in place (the state is a per-frame object, not React state). */
export function startGesture(
  state: GestureState,
  kind: GestureKind,
  nowMs: number,
  durationMs: number,
): void {
  state.kind = kind;
  state.startedAtMs = nowMs;
  state.durationMs = durationMs;
}

export function resetGesture(state: GestureState): void {
  state.kind = null;
  state.startedAtMs = 0;
  state.durationMs = 0;
}

/**
 * How far the gesture has got, 0..1: 0 before it starts and with none, 1 once over (a gesture
 * that has been over for a while looks exactly like none: the pose is neutral at both ends).
 */
export function gestureProgress(state: GestureState, nowMs: number): number {
  if (state.kind === null) return 0;
  if (state.durationMs <= 0) return nowMs >= state.startedAtMs ? 1 : 0;
  return Math.min(1, Math.max(0, (nowMs - state.startedAtMs) / state.durationMs));
}

/**
 * Has the hand reached the door yet, so that it swings shut? True from the push moment until the
 * gesture is reset (it stays true after the gesture ends: the door must not swing open again in
 * the frame between the gesture and the end of the exit).
 */
export function doorPushedShut(state: GestureState, nowMs: number): boolean {
  return (
    state.kind === "closeDoor" &&
    gestureProgress(state, nowMs) >= CHARACTER.pose.gestures.closeDoor.pushAt
  );
}
