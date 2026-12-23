import { describe, expect, it, vi } from "vitest";

import { runStagedBuild, totalWeight, yieldToMain, type BuildStage } from "./stagedBuild";

const instant = () => Promise.resolve();

function makeStages(log: string[], weights: number[]): BuildStage<string[]>[] {
  return weights.map((weight, index) => ({
    name: `stage${index}`,
    weight,
    run: (target) => {
      target.push(`run${index}`);
      log.push(`run${index}`);
    },
  }));
}

describe("runStagedBuild", () => {
  it("yields before every stage and runs them in order", async () => {
    const log: string[] = [];
    const target: string[] = [];
    const yieldFn = vi.fn(() => {
      log.push("yield");
      return Promise.resolve();
    });
    const result = await runStagedBuild(target, makeStages(log, [1, 1, 1]), {
      yieldToMain: yieldFn,
    });
    expect(log).toEqual(["yield", "run0", "yield", "run1", "yield", "run2"]);
    expect(target).toEqual(["run0", "run1", "run2"]);
    expect(result).toMatchObject({ completed: true, stagesRun: 3 });
  });

  it("reports the weighted progress, ending at exactly 1", async () => {
    const progress: number[] = [];
    await runStagedBuild([] as string[], makeStages([], [1, 2, 1]), {
      yieldToMain: instant,
      onProgress: (fraction) => progress.push(fraction),
    });
    expect(progress).toEqual([0.25, 0.75, 1]);
  });

  it("reports 1 for an empty build and for zero weights", async () => {
    const empty: number[] = [];
    const resultEmpty = await runStagedBuild([] as string[], [], {
      yieldToMain: instant,
      onProgress: (fraction) => empty.push(fraction),
    });
    expect(empty).toEqual([1]);
    expect(resultEmpty.completed).toBe(true);

    const zero: number[] = [];
    await runStagedBuild([] as string[], makeStages([], [0, 0]), {
      yieldToMain: instant,
      onProgress: (fraction) => zero.push(fraction),
    });
    expect(zero).toEqual([1, 1]);
  });

  it("measures the total and the busy time with the injected clock", async () => {
    let clock = 0;
    const stages: BuildStage<null>[] = [
      {
        name: "a",
        weight: 1,
        run: () => {
          clock += 10;
        },
      },
      {
        name: "b",
        weight: 1,
        run: () => {
          clock += 5;
        },
      },
    ];
    const result = await runStagedBuild(null, stages, {
      now: () => clock,
      yieldToMain: () => {
        clock += 100;
        return Promise.resolve();
      },
    });
    expect(result.busyMs).toBe(15);
    expect(result.ms).toBe(215);
  });

  it("stops before the next stage when aborted and keeps what was built", async () => {
    const controller = new AbortController();
    const target: string[] = [];
    const stages = makeStages([], [1, 1, 1]);
    const first = stages[0];
    if (!first) throw new Error("test setup");
    stages[0] = {
      ...first,
      run: (t) => {
        first.run(t);
        controller.abort();
      },
    };
    const progress: number[] = [];
    const result = await runStagedBuild(target, stages, {
      signal: controller.signal,
      yieldToMain: instant,
      onProgress: (fraction) => progress.push(fraction),
    });
    expect(result).toMatchObject({ completed: false, stagesRun: 1 });
    expect(target).toEqual(["run0"]);
    expect(progress).toHaveLength(1);
  });

  it("does not run anything when already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const target: string[] = [];
    const result = await runStagedBuild(target, makeStages([], [1, 1]), {
      signal: controller.signal,
      yieldToMain: instant,
    });
    expect(result.completed).toBe(false);
    expect(target).toEqual([]);
  });

  it("rejects when a stage throws", async () => {
    const stages: BuildStage<null>[] = [
      {
        name: "boom",
        weight: 1,
        run: () => {
          throw new Error("boom");
        },
      },
    ];
    await expect(runStagedBuild(null, stages, { yieldToMain: instant })).rejects.toThrow("boom");
  });

  it("sums the weights", () => {
    expect(totalWeight(makeStages([], [1, 2, 3]))).toBe(6);
  });
});

describe("yieldToMain", () => {
  it("resolves through scheduler.yield when the browser has it", async () => {
    const scheduler = { yield: vi.fn(() => Promise.resolve()) };
    vi.stubGlobal("scheduler", scheduler);
    try {
      await yieldToMain();
      expect(scheduler.yield).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("falls back to a MessageChannel, then to setTimeout", async () => {
    vi.stubGlobal("scheduler", undefined);
    const post = vi.spyOn(MessagePort.prototype, "postMessage");
    const timeout = vi.spyOn(globalThis, "setTimeout");
    try {
      await yieldToMain();
      expect(post).toHaveBeenCalledTimes(1);
      expect(timeout).not.toHaveBeenCalled();
      vi.stubGlobal("MessageChannel", undefined);
      await yieldToMain();
      expect(post).toHaveBeenCalledTimes(1);
      expect(timeout).toHaveBeenCalledTimes(1);
    } finally {
      post.mockRestore();
      timeout.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
