import { TRANSITION, type EaseName } from "@/config/transition";

/**
 * The timeline of the door transition as pure functions of the wall clock (docs/adr/0010). Nothing
 * here knows about React, three or timers: the machine in `navigation.ts` stores when each stage
 * began, and everything that moves (the light, the camera, the character) is derived from
 * `(sequence, nowMs)`, so a frame that arrives late or a tab that was hidden catches up exactly.
 */

export type SequenceKind = "enter" | "exit";
export type SequenceStage = "run" | "cover" | "committed" | "waiting" | "reveal";

/** What the timeline needs to know about a sequence. */
export interface TimedSequence {
  kind: SequenceKind;
  stage: SequenceStage;
  reduced: boolean;
  /** Origin of the entry run / the exit cover. */
  startedAtMs: number;
  /** When the route push was issued (null before). */
  committedAtMs: number | null;
  /** Origin of the reveal (null before). */
  revealAtMs: number | null;
}

const HALF = 1 / 2;

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** An easing curve by name, on 0..1 (clamped), with `ease(0) = 0` and `ease(1) = 1`. */
export function ease(name: EaseName, t: number): number {
  const x = clamp01(t);
  switch (name) {
    case "linear":
      return x;
    case "easeInOutSine":
      return (1 - Math.cos(Math.PI * x)) * HALF;
    case "easeInOutCubic":
      return x < HALF ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 * HALF;
    case "easeOutCubic":
      return 1 - (1 - x) ** 3;
  }
}

/** Progress of a stage: how far `nowMs` is into `[originMs, originMs + durationMs]`, clamped to 0..1. */
export function progress(originMs: number, durationMs: number, nowMs: number): number {
  if (durationMs <= 0) return nowMs >= originMs ? 1 : 0;
  return clamp01((nowMs - originMs) / durationMs);
}

/** Has `durationMs` passed since `originMs`, give or take the tolerance of an early timer? */
export function isDue(originMs: number, durationMs: number, atMs: number): boolean {
  return atMs - originMs >= durationMs - TRANSITION.dueToleranceMs;
}

const { enter: ENTER, exit: EXIT, reduced: REDUCED } = TRANSITION;

/** How long after `startedAtMs` the route is pushed (entry: the light is opaque; exit: it covers). */
export function commitDueMs(sequence: Pick<TimedSequence, "kind" | "reduced">): number {
  if (sequence.reduced) return REDUCED.veilMs;
  return sequence.kind === "enter" ? ENTER.commitMs : EXIT.coverMs;
}

/** How long after `revealAtMs` the light has lifted (entry) or the whole exit is over (exit). */
export function doneDueMs(sequence: Pick<TimedSequence, "kind" | "reduced">): number {
  if (sequence.reduced) return REDUCED.veilMs;
  return sequence.kind === "enter" ? ENTER.revealMs : EXIT.doneMs;
}

/** How long the light itself takes to lift once revealed. */
function revealVeilMs(sequence: Pick<TimedSequence, "kind" | "reduced">): number {
  if (sequence.reduced) return REDUCED.veilMs;
  return sequence.kind === "enter" ? ENTER.revealMs : EXIT.revealMs;
}

/** Opacity (0..1) of the warm light over the whole screen. */
export function veilAt(sequence: TimedSequence | null, nowMs: number): number {
  if (sequence === null) return 0;
  const { kind, stage, reduced, startedAtMs, revealAtMs } = sequence;

  if (stage === "reveal") {
    // The interior has mounted but not painted yet: the light stays until it has (the first paint
    // of a full-screen photo can stall for a few hundred ms, and the fade must not run in it).
    if (revealAtMs === null) return 1;
    const origin = revealAtMs;
    const curve = kind === "enter" ? ENTER.veilEase : EXIT.revealEase;
    return 1 - ease(curve, progress(origin, revealVeilMs(sequence), nowMs));
  }
  if (stage === "waiting") return 1;

  // run / cover / committed: rising. A committed sequence is fully opaque by construction.
  if (reduced) return ease("linear", progress(startedAtMs, REDUCED.veilMs, nowMs));
  if (kind === "enter") {
    return ease(ENTER.veilEase, progress(startedAtMs + ENTER.veilStartMs, ENTER.veilMs, nowMs));
  }
  return ease(EXIT.coverEase, progress(startedAtMs, EXIT.coverMs, nowMs));
}

/**
 * How far the camera has dollied towards the door (0 = the normal follow camera, 1 = at the
 * door). Entry: rises over the run. Exit: held at the door until the reveal, then pulls back.
 * Reduced motion: never.
 */
export function dollyAt(sequence: TimedSequence | null, nowMs: number): number {
  if (sequence === null || sequence.reduced) return 0;
  const { kind, stage, startedAtMs, revealAtMs } = sequence;
  if (kind === "enter") {
    if (stage === "run") return ease(ENTER.dollyEase, progress(startedAtMs, ENTER.dollyMs, nowMs));
    return 1;
  }
  if (stage === "reveal") {
    return 1 - ease(EXIT.pullBackEase, progress(revealAtMs ?? startedAtMs, EXIT.pullBackMs, nowMs));
  }
  return 1;
}

/** A due event the runner has to raise, and when. */
export type Due =
  | { kind: "commit"; atMs: number }
  | { kind: "painted"; atMs: number }
  | { kind: "done"; atMs: number }
  | { kind: "timeout"; atMs: number };

/**
 * The next timed event of a sequence (null while it waits on something that is not time: the
 * route, the scene, or the 3D side finishing the exit). The runner schedules exactly this.
 */
export function nextDue(sequence: TimedSequence | null): Due | null {
  if (sequence === null) return null;
  const { kind, stage, startedAtMs, committedAtMs, revealAtMs } = sequence;
  if (stage === "run" || stage === "cover") {
    return { kind: "commit", atMs: startedAtMs + commitDueMs(sequence) };
  }
  if (stage === "committed") {
    return { kind: "timeout", atMs: (committedAtMs ?? startedAtMs) + TRANSITION.watchdogMs };
  }
  // The exit's own end is raised by the 3D side (the character must have stopped walking).
  if (stage === "reveal" && kind === "enter") {
    // Waiting for the interior's first paint (normally reported by the page itself; this is the
    // fallback if it never is), then for the light to lift.
    if (revealAtMs === null) {
      return { kind: "painted", atMs: (committedAtMs ?? startedAtMs) + TRANSITION.paintFallbackMs };
    }
    return { kind: "done", atMs: revealAtMs + doneDueMs(sequence) };
  }
  return null;
}
