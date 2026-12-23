import { describe, expect, it } from "vitest";

import { BALLOON_COUNT, BALLOON_RULES, balloonLabel } from "@/config/lunapark/balloonRules";

import {
  createBalloonGame,
  hitsOf,
  isOver,
  passSecond,
  setTimed,
  shoot,
  type BalloonGame,
} from "./balloonGame";

const { darts, toWin, seconds } = BALLOON_RULES;

function shootAll(game: BalloonGame, shots: readonly (number | null)[]): BalloonGame {
  return shots.reduce(shoot, game);
}

const first = (count: number) => Array.from({ length: count }, (_, index) => index);

describe("the balloon game", () => {
  it("starts with every balloon, every dart and the clock standing", () => {
    const game = createBalloonGame();
    expect(game).toMatchObject({ phase: "ready", dartsLeft: darts, secondsLeft: seconds });
    expect(game.popped).toHaveLength(BALLOON_COUNT);
    expect(hitsOf(game)).toBe(0);
    expect(passSecond(game)).toBe(game);
  });

  it("begins with the first dart, also one that misses", () => {
    const game = shoot(createBalloonGame(), null);
    expect(game).toMatchObject({ phase: "playing", dartsLeft: darts - 1 });
    expect(hitsOf(game)).toBe(0);
    expect(game.shot).toEqual({ balloon: null, count: 1 });
  });

  it("is won with enough balloons, and the win is counted into the next game", () => {
    const game = shootAll(createBalloonGame(), first(toWin));
    expect(game).toMatchObject({ phase: "won", wins: 1 });
    expect(isOver(game)).toBe(true);
    expect(shoot(game, toWin)).toBe(game);
    expect(createBalloonGame(game)).toMatchObject({ phase: "ready", wins: 1 });
  });

  it("is lost when the darts run out", () => {
    const missed = first(darts - toWin + 1).map(() => null);
    const game = shootAll(createBalloonGame(), [...missed, ...first(toWin - 1)]);
    expect(game).toMatchObject({ phase: "lost", dartsLeft: 0, wins: 0 });
  });

  it("does not throw a dart at a balloon that is gone or not there", () => {
    const game = shoot(createBalloonGame(), 3);
    expect(shoot(game, 3)).toBe(game);
    expect(shoot(game, BALLOON_COUNT)).toBe(game);
    expect(shoot(game, -1)).toBe(game);
  });

  it("is lost when the time runs out, unless it is played without the clock", () => {
    let timed = shoot(createBalloonGame(), 0);
    for (let s = 0; s < seconds; s += 1) timed = passSecond(timed);
    expect(timed).toMatchObject({ phase: "lost", secondsLeft: 0 });
    const free = shoot(setTimed(createBalloonGame(), false), 0);
    expect(passSecond(free)).toBe(free);
    // Chosen before the first dart only.
    expect(setTimed(free, true)).toBe(free);
  });

  it("names each balloon by its number, row and colour", () => {
    expect(balloonLabel(0, false)).toBe("Balon 1, 1. sıra, kırmızı");
    expect(balloonLabel(7, true)).toMatch(/^Balon 8, 2\. sıra, .+, patladı$/);
    expect(new Set(first(BALLOON_COUNT).map((i) => balloonLabel(i, false))).size).toBe(
      BALLOON_COUNT,
    );
  });
});
