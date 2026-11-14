import { REP_CURVE, type Station } from "@/config/gym";

/** Where an exercise is: how far through the current repetition, and how many reached their top. */
export interface RepState {
  /** 0 at the start of a repetition, 1 at its hardest point (the chin over the bar, the bar on the chest). */
  amount: number;
  /** Repetitions that have reached their top so far. */
  count: number;
}

const HALF = 1 / 2;

/**
 * How far through a repetition the exercise is `elapsedS` seconds after the body settled onto the
 * station: a smooth (1 - cos) / 2 up to the top and back, with a short hold at each end
 * (`REP_CURVE.holdShare` of the period), repeating every `station.repPeriodS`. Pure and periodic.
 * Under reduced motion nothing repeats: the body keeps its first pose (`amount` 0, `count` 0).
 * Writes into `out` when given (the frame loop reuses one), else returns a fresh state.
 */
export function exerciseRep(
  elapsedS: number,
  station: Pick<Station, "repPeriodS">,
  reducedMotion: boolean,
  out: RepState = { amount: 0, count: 0 },
): RepState {
  if (reducedMotion || elapsedS <= 0) {
    out.amount = 0;
    out.count = 0;
    return out;
  }
  const cycles = elapsedS / station.repPeriodS;
  const whole = Math.floor(cycles);
  const phase = cycles - whole;
  const hold = REP_CURVE.holdShare;
  const run = HALF - hold;
  if (phase < hold) {
    out.amount = 0;
  } else if (phase < HALF) {
    out.amount = (1 - Math.cos((Math.PI * (phase - hold)) / run)) * HALF;
  } else if (phase < HALF + hold) {
    out.amount = 1;
  } else {
    out.amount = (1 + Math.cos((Math.PI * (phase - HALF - hold)) / run)) * HALF;
  }
  // A repetition counts when it reaches its top, which is half way through the period.
  out.count = whole + (phase >= HALF ? 1 : 0);
  return out;
}
