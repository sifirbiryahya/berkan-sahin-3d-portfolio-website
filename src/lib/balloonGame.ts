import { BALLOON_COUNT, BALLOON_RULES } from "@/config/lunapark/balloonRules";

/**
 * The rules of the balloon game (stage 18) as pure functions of a plain, immutable state: the scene
 * (a click on a balloon) and the page (a button of the grid) play the same game through the store
 * (`store/balloonGame.ts`). The numbers are in `config/lunapark/balloonRules.ts`.
 */
export type BalloonPhase = "ready" | "playing" | "won" | "lost";

export interface BalloonGame {
  phase: BalloonPhase;
  popped: readonly boolean[];
  dartsLeft: number;
  secondsLeft: number;
  /** False: played without the clock. */
  timed: boolean;
  /** The last dart: the balloon it popped, or null for a miss; `count` tells a new one from the old. */
  shot: { balloon: number | null; count: number };
  /** How many games were won since the page was opened (that many bears stand on the counter). */
  wins: number;
}

export function createBalloonGame(previous?: Pick<BalloonGame, "timed" | "wins">): BalloonGame {
  return {
    phase: "ready",
    popped: Array.from({ length: BALLOON_COUNT }, () => false),
    dartsLeft: BALLOON_RULES.darts,
    secondsLeft: BALLOON_RULES.seconds,
    timed: previous?.timed ?? true,
    shot: { balloon: null, count: 0 },
    wins: previous?.wins ?? 0,
  };
}

export function hitsOf(game: BalloonGame): number {
  return game.popped.filter(Boolean).length;
}

export function isOver(game: BalloonGame): boolean {
  return game.phase === "won" || game.phase === "lost";
}

/**
 * A dart is thrown at a balloon, or past them all (null). The first one starts the game. A dart at a
 * balloon that is gone, or after the end, is not thrown at all: the state stays the same object.
 */
export function shoot(game: BalloonGame, balloon: number | null): BalloonGame {
  if (isOver(game) || game.dartsLeft === 0) return game;
  if (balloon !== null && game.popped[balloon] !== false) return game;
  const popped =
    balloon === null ? game.popped : game.popped.map((gone, index) => gone || index === balloon);
  const next: BalloonGame = {
    ...game,
    phase: "playing",
    popped,
    dartsLeft: game.dartsLeft - 1,
    shot: { balloon, count: game.shot.count + 1 },
  };
  if (hitsOf(next) >= BALLOON_RULES.toWin) return { ...next, phase: "won", wins: game.wins + 1 };
  return next.dartsLeft === 0 ? { ...next, phase: "lost" } : next;
}

/** A second has passed: only a timed game that is being played loses it. */
export function passSecond(game: BalloonGame): BalloonGame {
  if (game.phase !== "playing" || !game.timed) return game;
  const secondsLeft = Math.max(0, game.secondsLeft - 1);
  return { ...game, secondsLeft, phase: secondsLeft === 0 ? "lost" : "playing" };
}

/** With or without the clock: chosen before the first dart. */
export function setTimed(game: BalloonGame, timed: boolean): BalloonGame {
  return game.phase === "ready" && game.timed !== timed ? { ...game, timed } : game;
}
