import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  BALLOON_COUNT,
  BALLOON_RULES,
  BALLOON_TEXT,
  balloonLabel,
  shotText,
} from "@/config/lunapark/balloonRules";
import { useBalloonGameStore } from "@/store/balloonGame";
import { useSceneStore } from "@/store/scene";

import { ACTIVITY_MENU_ATTRIBUTE } from "./ActivityControls";
import { BalloonGameHud, nextBalloon } from "./BalloonGameHud";

const store = () => useBalloonGameStore.getState();
const status = () => screen.getByTestId("balloon-status").textContent;
const balloon = (index: number) => screen.getByRole("button", { name: balloonLabel(index, false) });

beforeEach(() => {
  useSceneStore.setState({ status: "ready" });
  store().leave();
  // The choice of the clock outlives a visit.
  store().setTimed(true);
});
afterEach(() => {
  act(() => {
    store().leave();
    useSceneStore.getState().reset();
  });
});

function openGame() {
  render(
    <>
      <button {...{ [ACTIVITY_MENU_ATTRIBUTE]: "" }}>Aletler</button>
      <BalloonGameHud />
    </>,
  );
  const menu = screen.getByRole("button", { name: "Aletler" });
  menu.focus();
  act(() => store().enter());
  return menu;
}

function shootAll(balloons: readonly (number | null)[]) {
  act(() => balloons.forEach((index) => store().shoot(index)));
}

describe("the arrows in the grid of balloons", () => {
  it("move one balloon along the row or the column and stop at the edges", () => {
    expect(nextBalloon("ArrowRight", 0)).toBe(1);
    expect(nextBalloon("ArrowRight", 5)).toBe(5);
    expect(nextBalloon("ArrowLeft", 6)).toBe(6);
    expect(nextBalloon("ArrowDown", 2)).toBe(8);
    expect(nextBalloon("ArrowDown", 14)).toBe(14);
    expect(nextBalloon("ArrowUp", 8)).toBe(2);
    expect(nextBalloon("Home", 9)).toBe(6);
    expect(nextBalloon("End", 9)).toBe(11);
    expect(nextBalloon("a", 9)).toBeNull();
  });
});

describe("the balloon game's panel", () => {
  it("is there only while the character is at the stall", () => {
    render(<BalloonGameHud />);
    expect(screen.queryByRole("region", { name: BALLOON_TEXT.panelLabel })).toBeNull();
    act(() => store().enter());
    expect(screen.getByRole("region", { name: BALLOON_TEXT.panelLabel })).toBeVisible();
    act(() => store().leave());
    expect(screen.queryByRole("region", { name: BALLOON_TEXT.panelLabel })).toBeNull();
  });

  it("takes the focus from the Aletler button to the first balloon, and gives it back", () => {
    const menu = openGame();
    expect(balloon(0)).toHaveFocus();
    act(() => store().leave());
    expect(menu).toHaveFocus();
  });

  it("has every balloon as a button, one of them in the Tab order, moved by the arrows", () => {
    openGame();
    const grid = screen.getByRole("group", { name: BALLOON_TEXT.gridLabel });
    const buttons = within(grid).getAllByRole("button");
    expect(buttons).toHaveLength(BALLOON_COUNT);
    // The arrow is used up here: the character does not walk off.
    expect(fireEvent.keyDown(balloon(0), { key: "ArrowDown" })).toBe(false);
    expect(balloon(BALLOON_RULES.columns)).toHaveFocus();
    expect(buttons.filter((button) => button.tabIndex === 0)).toEqual([
      balloon(BALLOON_RULES.columns),
    ]);
  });

  it("throws a dart from a button, says how it went and marks the balloon as gone", () => {
    openGame();
    fireEvent.click(balloon(3));
    expect(status()).toBe(shotText(true, 1, BALLOON_RULES.darts - 1));
    const gone = screen.getByRole("button", { name: balloonLabel(3, true) });
    expect(gone).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(gone);
    expect(store().game.dartsLeft).toBe(BALLOON_RULES.darts - 1);
  });

  it("offers a game without the clock before the first dart only", () => {
    openGame();
    fireEvent.click(screen.getByRole("checkbox", { name: BALLOON_TEXT.untimed }));
    expect(store().game.timed).toBe(false);
    expect(screen.getByText(BALLOON_TEXT.untimedValue)).toBeVisible();
    shootAll([null]);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("says when little time is left, once", () => {
    openGame();
    shootAll([null]);
    act(() => {
      for (let s = BALLOON_RULES.seconds; s > BALLOON_RULES.warnAtS; s -= 1) store().passSecond();
    });
    expect(status()).toBe(BALLOON_TEXT.hurry);
  });

  it("goes on to a new game from the end, by keyboard", () => {
    openGame();
    shootAll(Array.from({ length: BALLOON_RULES.toWin }, (_, index) => index));
    expect(status()).toBe(BALLOON_TEXT.won);
    const again = screen.getByRole("button", { name: BALLOON_TEXT.again });
    expect(again).toHaveFocus();
    fireEvent.click(again);
    expect(store().game.phase).toBe("ready");
    expect(balloon(0)).toHaveFocus();
  });

  it("tells a game lost for want of darts from one lost for want of time", () => {
    openGame();
    shootAll(Array.from({ length: BALLOON_RULES.darts }, () => null));
    expect(status()).toBe(BALLOON_TEXT.lostDarts);
    act(() => {
      store().restart();
      store().shoot(null);
      for (let s = 0; s < BALLOON_RULES.seconds; s += 1) store().passSecond();
    });
    expect(status()).toBe(BALLOON_TEXT.lostTime);
  });
});

describe("the panel where there is no room (stage 20)", () => {
  const details = () => screen.getByRole("button", { name: BALLOON_TEXT.details });

  it("opens the rest behind a button, and Escape closes it without leaving the stall", () => {
    openGame();
    const leave = vi.fn();
    document.addEventListener("keydown", (event) => !event.defaultPrevented && leave(), {
      once: true,
    });
    expect(details()).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(details());
    expect(details()).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById(details().getAttribute("aria-controls") ?? "")).not.toBeNull();

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(details()).toHaveAttribute("aria-expanded", "false");
    expect(details()).toHaveFocus();
    expect(leave).not.toHaveBeenCalled();
  });

  it("closes with the first dart, so the next Escape leaves the stall", () => {
    openGame();
    fireEvent.click(details());
    shootAll([null]);
    // False would mean that the key was used up.
    expect(fireEvent.keyDown(document.body, { key: "Escape" })).toBe(true);
    act(() => store().restart());
    expect(details()).toHaveAttribute("aria-expanded", "false");
  });

  it("has no such button once the game is under way: there is nothing more to show", () => {
    openGame();
    shootAll([null]);
    expect(screen.queryByRole("button", { name: BALLOON_TEXT.details })).not.toBeInTheDocument();
  });
});
