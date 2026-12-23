import { create } from "zustand";

import {
  createBalloonGame,
  passSecond,
  setTimed,
  shoot,
  type BalloonGame,
} from "@/lib/balloonGame";

/**
 * The balloon game between the 3D scene and the page (stage 18): the scene opens it when the
 * character stands at the stall, throws a dart where the visitor clicks and lets the seconds pass;
 * the page shows the state and throws from its grid of buttons. The rules are `lib/balloonGame.ts`.
 * Written once per dart and second, never per frame.
 */
export interface BalloonGameState {
  /** The character is at the stall. */
  open: boolean;
  game: BalloonGame;
}

export interface BalloonGameActions {
  enter: () => void;
  leave: () => void;
  shoot: (balloon: number | null) => void;
  passSecond: () => void;
  setTimed: (timed: boolean) => void;
  restart: () => void;
}

export const useBalloonGameStore = create<BalloonGameState & BalloonGameActions>()((set) => {
  const change = (next: (game: BalloonGame) => BalloonGame) =>
    set((state) => {
      const game = next(state.game);
      return game === state.game ? state : { game };
    });
  return {
    open: false,
    game: createBalloonGame(),
    enter: () => set(({ game }) => ({ open: true, game: createBalloonGame(game) })),
    leave: () => set(({ game }) => ({ open: false, game: createBalloonGame(game) })),
    shoot: (balloon) => change((game) => shoot(game, balloon)),
    passSecond: () => change(passSecond),
    setTimed: (timed) => change((game) => setTimed(game, timed)),
    restart: () => set(({ game }) => ({ game: createBalloonGame(game) })),
  };
});
