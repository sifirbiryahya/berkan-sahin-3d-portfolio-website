import { describe, expect, it } from "vitest";

import { TRANSITION } from "@/config/transition";

import {
  clamp01,
  commitDueMs,
  doneDueMs,
  dollyAt,
  ease,
  isDue,
  nextDue,
  progress,
  veilAt,
  type SequenceStage,
  type TimedSequence,
} from "./sequence";

const T0 = 10_000;

function seq(overrides: Partial<TimedSequence>): TimedSequence {
  return {
    kind: "enter",
    stage: "run",
    reduced: false,
    startedAtMs: T0,
    committedAtMs: null,
    revealAtMs: null,
    ...overrides,
  };
}

describe("config sanity", () => {
  it("pushes the route only once the light is fully opaque", () => {
    const { enter } = TRANSITION;
    expect(enter.commitMs).toBeGreaterThanOrEqual(enter.veilStartMs + enter.veilMs);
    // The camera is at the door by the time the light is opaque, never later.
    expect(enter.dollyMs).toBeLessThanOrEqual(enter.commitMs);
    expect(TRANSITION.exit.doneMs).toBeGreaterThanOrEqual(TRANSITION.exit.pullBackMs);
    expect(TRANSITION.exit.doneMs).toBeGreaterThanOrEqual(TRANSITION.exit.revealMs);
  });

  it("keeps the entry within the requested 1.2 to 1.8 seconds up to the push", () => {
    expect(TRANSITION.enter.commitMs).toBeGreaterThanOrEqual(1000);
    expect(TRANSITION.enter.commitMs).toBeLessThanOrEqual(1800);
  });

  it("gives up on a pushed route later than any stage lasts", () => {
    expect(TRANSITION.watchdogMs).toBeGreaterThan(
      TRANSITION.enter.commitMs + TRANSITION.exit.doneMs,
    );
  });
});

describe("ease", () => {
  const names = ["linear", "easeInOutSine", "easeInOutCubic", "easeOutCubic"] as const;

  it.each(names)("%s runs from 0 to 1, monotonically, and clamps outside", (name) => {
    expect(ease(name, 0)).toBeCloseTo(0);
    expect(ease(name, 1)).toBeCloseTo(1);
    expect(ease(name, -3)).toBeCloseTo(0);
    expect(ease(name, 9)).toBeCloseTo(1);
    let previous = 0;
    for (let i = 1; i <= 100; i += 1) {
      const value = ease(name, i / 100);
      expect(value).toBeGreaterThanOrEqual(previous - 1e-12);
      previous = value;
    }
  });

  it("the in-out curves pass through the middle at 0.5", () => {
    expect(ease("easeInOutSine", 0.5)).toBeCloseTo(0.5);
    expect(ease("easeInOutCubic", 0.5)).toBeCloseTo(0.5);
  });
});

describe("progress, clamp01 and isDue", () => {
  it("is 0 before, 1 after and linear within a stage", () => {
    expect(progress(100, 200, 50)).toBe(0);
    expect(progress(100, 200, 200)).toBe(0.5);
    expect(progress(100, 200, 900)).toBe(1);
    expect(clamp01(1.5)).toBe(1);
    expect(clamp01(-1)).toBe(0);
  });

  it("treats a zero-length stage as done once started", () => {
    expect(progress(100, 0, 99)).toBe(0);
    expect(progress(100, 0, 100)).toBe(1);
  });

  it("accepts a timer that fires a few milliseconds early, not more", () => {
    expect(isDue(1000, 500, 1500)).toBe(true);
    expect(isDue(1000, 500, 1500 - TRANSITION.dueToleranceMs)).toBe(true);
    expect(isDue(1000, 500, 1500 - TRANSITION.dueToleranceMs - 1)).toBe(false);
  });
});

describe("veilAt: the warm light", () => {
  const { enter, exit, reduced } = TRANSITION;

  it("is 0 without a sequence", () => {
    expect(veilAt(null, T0)).toBe(0);
  });

  it("entry: waits, rises over its window and is fully opaque at the push", () => {
    const run = seq({});
    expect(veilAt(run, T0)).toBe(0);
    expect(veilAt(run, T0 + enter.veilStartMs)).toBe(0);
    const middle = veilAt(run, T0 + enter.veilStartMs + enter.veilMs / 2);
    expect(middle).toBeGreaterThan(0.4);
    expect(middle).toBeLessThan(0.6);
    expect(veilAt(run, T0 + enter.commitMs)).toBeCloseTo(1);
    expect(veilAt(seq({ stage: "committed", committedAtMs: T0 + enter.commitMs }), T0 + 5000)).toBe(
      1,
    );
  });

  it("entry: rises monotonically and never exceeds 1", () => {
    let previous = 0;
    for (let ms = 0; ms <= enter.commitMs + 200; ms += 20) {
      const value = veilAt(seq({}), T0 + ms);
      expect(value).toBeGreaterThanOrEqual(previous - 1e-12);
      expect(value).toBeLessThanOrEqual(1);
      previous = value;
    }
  });

  it("entry reveal: stays fully opaque until the page has painted, whatever the clock says", () => {
    const waiting = seq({ stage: "reveal", committedAtMs: T0 + 1000, revealAtMs: null });
    for (const ms of [1000, 2000, 60_000]) expect(veilAt(waiting, T0 + ms)).toBe(1);
  });

  it("entry reveal: starts opaque (continuous with the push) and lifts to 0", () => {
    const reveal = seq({ stage: "reveal", committedAtMs: T0 + 1000, revealAtMs: T0 + 1500 });
    expect(veilAt(reveal, T0 + 1500)).toBeCloseTo(1);
    expect(veilAt(reveal, T0 + 1500 + enter.revealMs)).toBeCloseTo(0);
    expect(veilAt(reveal, T0 + 99_000)).toBeCloseTo(0);
    expect(veilAt(reveal, T0 + 1500 + enter.revealMs / 2)).toBeCloseTo(0.5, 1);
  });

  it("exit: covers over the interior, stays opaque while waiting, lifts in the reveal", () => {
    const cover = seq({ kind: "exit", stage: "cover" });
    expect(veilAt(cover, T0)).toBe(0);
    expect(veilAt(cover, T0 + exit.coverMs)).toBeCloseTo(1);
    expect(
      veilAt(seq({ kind: "exit", stage: "committed", committedAtMs: T0 + 450 }), T0 + 9000),
    ).toBe(1);
    expect(
      veilAt(seq({ kind: "exit", stage: "waiting", committedAtMs: T0 + 450 }), T0 + 60_000),
    ).toBe(1);
    const reveal = seq({ kind: "exit", stage: "reveal", revealAtMs: T0 + 3000 });
    expect(veilAt(reveal, T0 + 3000)).toBeCloseTo(1);
    expect(veilAt(reveal, T0 + 3000 + exit.revealMs)).toBeCloseTo(0);
  });

  it("is continuous across the stage seams (no jump when the stage changes)", () => {
    const committedAt = T0 + enter.commitMs;
    const before = veilAt(
      seq({ stage: "committed", committedAtMs: committedAt }),
      committedAt + 50,
    );
    const after = veilAt(
      seq({ stage: "reveal", committedAtMs: committedAt, revealAtMs: committedAt + 50 }),
      committedAt + 50,
    );
    expect(before).toBe(1);
    expect(after).toBeCloseTo(1);
  });

  it("reduced motion: a short linear crossfade both ways", () => {
    const run = seq({ reduced: true });
    expect(veilAt(run, T0 + reduced.veilMs / 2)).toBeCloseTo(0.5);
    expect(veilAt(run, T0 + reduced.veilMs)).toBeCloseTo(1);
    const reveal = seq({ reduced: true, stage: "reveal", revealAtMs: T0 + 400 });
    expect(veilAt(reveal, T0 + 400 + reduced.veilMs)).toBeCloseTo(0);
  });
});

describe("dollyAt: the camera towards the door", () => {
  const { enter, exit } = TRANSITION;

  it("is 0 without a sequence and under reduced motion", () => {
    expect(dollyAt(null, T0)).toBe(0);
    expect(dollyAt(seq({ reduced: true }), T0 + 500)).toBe(0);
    expect(dollyAt(seq({ reduced: true, kind: "exit", stage: "waiting" }), T0 + 500)).toBe(0);
  });

  it("entry: rises from 0 to 1 over the run, then holds at the door", () => {
    expect(dollyAt(seq({}), T0)).toBe(0);
    expect(dollyAt(seq({}), T0 + enter.dollyMs)).toBeCloseTo(1);
    expect(dollyAt(seq({ stage: "committed" }), T0 + 5000)).toBe(1);
    expect(dollyAt(seq({ stage: "reveal", revealAtMs: T0 + 1000 }), T0 + 1200)).toBe(1);
  });

  it("exit: held at the door until the reveal, then pulls back to 0", () => {
    for (const stage of [
      "cover",
      "committed",
      "waiting",
    ] as const satisfies readonly SequenceStage[]) {
      expect(dollyAt(seq({ kind: "exit", stage }), T0 + 50)).toBe(1);
    }
    const reveal = seq({ kind: "exit", stage: "reveal", revealAtMs: T0 + 3000 });
    expect(dollyAt(reveal, T0 + 3000)).toBeCloseTo(1);
    expect(dollyAt(reveal, T0 + 3000 + exit.pullBackMs)).toBeCloseTo(0);
  });

  it("the entry's last value and the exit's first value agree (the camera never jumps)", () => {
    expect(dollyAt(seq({ stage: "committed" }), T0 + 2000)).toBe(
      dollyAt(seq({ kind: "exit", stage: "waiting" }), T0 + 9000),
    );
  });
});

describe("due times", () => {
  it("entry and exit are pushed when the light is opaque; reduced motion is quicker", () => {
    expect(commitDueMs({ kind: "enter", reduced: false })).toBe(TRANSITION.enter.commitMs);
    expect(commitDueMs({ kind: "exit", reduced: false })).toBe(TRANSITION.exit.coverMs);
    expect(commitDueMs({ kind: "enter", reduced: true })).toBe(TRANSITION.reduced.veilMs);
    expect(commitDueMs({ kind: "exit", reduced: true })).toBe(TRANSITION.reduced.veilMs);
  });

  it("the end of the reveal: entry when the light lifted, exit when the whole exit is over", () => {
    expect(doneDueMs({ kind: "enter", reduced: false })).toBe(TRANSITION.enter.revealMs);
    expect(doneDueMs({ kind: "exit", reduced: false })).toBe(TRANSITION.exit.doneMs);
    expect(doneDueMs({ kind: "exit", reduced: true })).toBe(TRANSITION.reduced.veilMs);
  });
});

describe("nextDue: what the runner schedules", () => {
  it("entry run and exit cover: the commit", () => {
    expect(nextDue(seq({}))).toEqual({ kind: "commit", atMs: T0 + TRANSITION.enter.commitMs });
    expect(nextDue(seq({ kind: "exit", stage: "cover" }))).toEqual({
      kind: "commit",
      atMs: T0 + TRANSITION.exit.coverMs,
    });
  });

  it("committed: the watchdog, counted from the push", () => {
    const committed = seq({ stage: "committed", committedAtMs: T0 + 1000 });
    expect(nextDue(committed)).toEqual({
      kind: "timeout",
      atMs: T0 + 1000 + TRANSITION.watchdogMs,
    });
  });

  it("entry reveal before its first paint: the fallback that releases the light", () => {
    const waiting = seq({ stage: "reveal", committedAtMs: T0 + 1000, revealAtMs: null });
    expect(nextDue(waiting)).toEqual({
      kind: "painted",
      atMs: T0 + 1000 + TRANSITION.paintFallbackMs,
    });
  });

  it("entry reveal: its end. Exit reveal and waiting: nothing (other parties raise those)", () => {
    expect(nextDue(seq({ stage: "reveal", revealAtMs: T0 + 1500 }))).toEqual({
      kind: "done",
      atMs: T0 + 1500 + TRANSITION.enter.revealMs,
    });
    expect(nextDue(seq({ kind: "exit", stage: "reveal", revealAtMs: T0 + 3000 }))).toBeNull();
    expect(nextDue(seq({ kind: "exit", stage: "waiting" }))).toBeNull();
    expect(nextDue(null)).toBeNull();
  });

  it("is idempotent: asking twice gives the same answer", () => {
    const sequence = seq({});
    expect(nextDue(sequence)).toEqual(nextDue(sequence));
  });
});
