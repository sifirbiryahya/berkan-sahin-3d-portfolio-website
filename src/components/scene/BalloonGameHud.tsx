"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { RotateCcw } from "@/components/ui/icons";
import {
  BALLOON_COUNT,
  BALLOON_RULES,
  BALLOON_TEXT,
  balloonColor,
  balloonLabel,
  shotText,
} from "@/config/lunapark/balloonRules";
import { hitsOf, isOver, type BalloonGame } from "@/lib/balloonGame";
import { cx } from "@/lib/cx";
import { useBalloonGameStore } from "@/store/balloonGame";
import { useSceneStore } from "@/store/scene";

import { ACTIVITY_MENU_ATTRIBUTE, activityMenuOrPage } from "./ActivityControls";
import { useFocusHandOff } from "./useFocusHandOff";

const { rows, columns, toWin, warnAtS } = BALLOON_RULES;
const ROWS = Array.from({ length: rows }, (_, row) =>
  Array.from({ length: columns }, (__, column) => row * columns + column),
);

/** What a screen reader hears when the game changes, or null when nothing is to be said. */
export function balloonAnnouncement(game: BalloonGame, previous: BalloonGame): string | null {
  if (game.phase !== previous.phase) {
    if (game.phase === "won") return BALLOON_TEXT.won;
    if (game.phase === "lost") return lostText(game);
  }
  if (game.shot.count > previous.shot.count) {
    return shotText(game.shot.balloon !== null, hitsOf(game), game.dartsLeft);
  }
  const hurries = game.phase === "playing" && game.secondsLeft === warnAtS;
  return hurries && previous.secondsLeft > warnAtS ? BALLOON_TEXT.hurry : null;
}

function lostText(game: BalloonGame): string {
  return game.dartsLeft === 0 ? BALLOON_TEXT.lostDarts : BALLOON_TEXT.lostTime;
}

/** The balloon an arrow, Home or End moves to from `at`, or null for any other key. */
export function nextBalloon(key: string, at: number): number | null {
  const column = at % columns;
  const moves: Partial<Record<string, number>> = {
    ArrowLeft: column > 0 ? at - 1 : at,
    ArrowRight: column < columns - 1 ? at + 1 : at,
    ArrowUp: at >= columns ? at - columns : at,
    ArrowDown: at < BALLOON_COUNT - columns ? at + columns : at,
    Home: at - column,
    End: at - column + columns - 1,
  };
  return moves[key] ?? null;
}

const SECONDS_PER_MINUTE = 60;

function clock(seconds: number): string {
  const rest = String(seconds % SECONDS_PER_MINUTE).padStart(2, "0");
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${rest}`;
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5">
      <dt className="text-xs text-foreground-muted">{label}</dt>
      <dd className="font-semibold text-foreground tabular-nums">{children}</dd>
    </div>
  );
}

/**
 * The balloons as buttons, laid out as they hang: the arrows move between them (one of them is in
 * the Tab order), Enter or Space throws a dart. Out of sight until the keyboard is in it, since a
 * mouse or a finger aims at the balloons themselves.
 */
function BalloonGrid({ game }: { game: BalloonGame }) {
  const [at, setAt] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const over = isOver(game);
  const onKeyDown = (event: KeyboardEvent) => {
    const next = nextBalloon(event.key, at);
    if (next === null) return;
    // Handled here: the arrows must not walk the character away from the stall.
    event.preventDefault();
    setAt(next);
    buttons.current[next]?.focus();
  };
  return (
    <div
      role="group"
      aria-label={BALLOON_TEXT.gridLabel}
      data-balloon-grid
      className="flex max-w-full flex-col gap-1 not-has-focus-visible:sr-only"
    >
      {ROWS.map((row) => (
        <div key={row[0]} className="flex justify-center gap-1">
          {row.map((index) => {
            const gone = game.popped[index] === true;
            return (
              <button
                key={index}
                ref={(element) => {
                  buttons.current[index] = element;
                }}
                type="button"
                tabIndex={index === at ? 0 : -1}
                aria-label={balloonLabel(index, gone)}
                // Still reachable, so the arrows keep their place and it is heard that it is gone.
                aria-disabled={gone || over}
                onFocus={() => setAt(index)}
                onKeyDown={onKeyDown}
                onClick={() => useBalloonGameStore.getState().shoot(index)}
                // Narrower where the panel is, or with large text; never under 24 px (WCAG 2.5.8).
                className="flex h-11 w-11 min-w-[24px] items-center justify-center rounded-lg border border-border text-sm font-semibold text-foreground"
              >
                <span
                  aria-hidden
                  style={gone ? undefined : { backgroundColor: balloonColor(index).color }}
                  className={cx(
                    "aspect-square w-6 max-w-[80%] rounded-full border",
                    // The ring gives every colour 3:1 against the panel (WCAG 1.4.11): the blue has less.
                    "border-foreground-muted",
                    gone && "border-dashed",
                  )}
                />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/**
 * The balloon game's panel (stage 18): the time, the darts and the hits, how to play, "Yeniden oyna"
 * once it is over, and the balloons as buttons for the keyboard. It stands over the "Aletler" and
 * "Çık" buttons while the character is at the stall. What happens is said by a polite live region
 * (the panel's own numbers are not live). The clock can be turned off before the first dart
 * (WCAG 2.2.1).
 */
export function BalloonGameHud() {
  const ready = useSceneStore((state) => state.status === "ready");
  const open = useBalloonGameStore((state) => state.open);
  const game = useBalloonGameStore((state) => state.game);
  const [message, setMessage] = useState({ text: "", id: 0 });
  const untimedId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const shown = ready && open;
  const over = isOver(game);
  // The stall was left with the focus in the panel (Escape): on to "Aletler".
  useFocusHandOff(shown, panel, activityMenuOrPage);

  useEffect(
    () =>
      useBalloonGameStore.subscribe((state, previous) => {
        if (state.open !== previous.open) {
          // Nothing of the last visit is left to be read.
          setMessage((last) => ({ text: "", id: last.id + 1 }));
          return;
        }
        if (!state.open) return;
        const text = balloonAnnouncement(state.game, previous.game);
        if (text !== null) setMessage((last) => ({ text, id: last.id + 1 }));
      }),
    [],
  );

  // Chosen from the "Aletler" menu with the keyboard: the focus goes on to the balloons.
  useEffect(() => {
    if (!shown) return;
    const menu = document.querySelector<HTMLElement>(`[${ACTIVITY_MENU_ATTRIBUTE}]`);
    if (menu === null || document.activeElement !== menu) return;
    panel.current?.querySelector<HTMLElement>("[data-balloon-grid] button")?.focus();
  }, [shown]);

  // The game is over while the keyboard is on the balloons: on to "Yeniden oyna", and back again.
  useEffect(() => {
    const inside = panel.current?.contains(document.activeElement) ?? false;
    if (over && inside) again.current?.focus({ preventScroll: true });
  }, [over]);

  // The panel's content changes with the phase; in a low window it scrolls, so what has the focus
  // could end up out of sight (WCAG 2.4.11).
  useEffect(() => {
    const focused = document.activeElement;
    if (panel.current?.contains(focused)) focused?.scrollIntoView({ block: "nearest" });
  }, [game.phase]);

  const playAgain = () => {
    useBalloonGameStore.getState().restart();
    panel.current
      ?.querySelector<HTMLElement>('[data-balloon-grid] button[tabindex="0"]')
      ?.focus({ preventScroll: true });
  };

  const result =
    game.phase === "won" ? BALLOON_TEXT.won : game.phase === "lost" ? lostText(game) : null;
  return (
    <>
      <div aria-live="polite" aria-atomic="true" data-testid="balloon-status" className="sr-only">
        <span key={message.id}>{message.text}</span>
      </div>
      {shown ? (
        <GlassPanel
          ref={panel}
          role="region"
          aria-label={BALLOON_TEXT.panelLabel}
          data-balloon-game={game.phase}
          padding="none"
          // Under a low window's top (200% to 400% zoom) it scrolls instead of running off the
          // screen: the floor is what is left above the buttons in a window 256 px high (WCAG 1.4.10).
          // On a wide, low screen it is narrower and tighter, so the balloons stand beside it
          // (`BALLOON_CAMERA.side`), and ends under the sound and settings buttons.
          className="flex max-h-[max(3.25rem,calc(100svh-13rem))] min-h-0 w-[min(20rem,calc(100vw-1.5rem))] flex-col items-center gap-2 overflow-y-auto px-3 py-2.5 text-sm low-side:max-h-[max(3.25rem,calc(100svh-17rem))] low-side:w-64 low-side:gap-1 low-side:py-1.5 low-side:text-xs [@media(max-height:20rem)]:py-0.5"
        >
          <dl className="flex w-full flex-wrap justify-between gap-x-3">
            <Stat label={BALLOON_TEXT.time}>
              {game.timed ? clock(game.secondsLeft) : BALLOON_TEXT.untimedValue}
            </Stat>
            <Stat label={BALLOON_TEXT.darts}>{game.dartsLeft}</Stat>
            <Stat label={BALLOON_TEXT.hits}>
              {hitsOf(game)}/{toWin}
            </Stat>
          </dl>
          {result !== null ? (
            <>
              <p className="text-center font-semibold text-foreground">{result}</p>
              <Button
                ref={again}
                variant="secondary"
                size="md"
                leadingIcon={<RotateCcw aria-hidden className="size-4" />}
                onClick={playAgain}
              >
                {BALLOON_TEXT.again}
              </Button>
            </>
          ) : null}
          {game.phase === "ready" ? (
            <>
              <p className="text-foreground-muted">
                <span className="[@media(max-height:26rem)]:hidden">
                  {BALLOON_TEXT.hintControls}{" "}
                </span>
                {BALLOON_TEXT.hintGoal}
              </p>
              <label
                htmlFor={untimedId}
                className="flex min-h-11 cursor-pointer items-center gap-2 self-start text-foreground low-side:min-h-8"
              >
                <input
                  id={untimedId}
                  type="checkbox"
                  aria-labelledby={`${untimedId}-label`}
                  checked={!game.timed}
                  onChange={(event) =>
                    useBalloonGameStore.getState().setTimed(!event.target.checked)
                  }
                  className="size-5 accent-secondary"
                />
                <span id={`${untimedId}-label`}>{BALLOON_TEXT.untimed}</span>
              </label>
            </>
          ) : null}
          <BalloonGrid game={game} />
        </GlassPanel>
      ) : null}
    </>
  );
}
