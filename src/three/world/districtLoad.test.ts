import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { holdModelSet, releaseModelSet } from "../models/modelCache";
import type { ModelSet } from "../models/modelSet";

import { startDistrictLoad } from "./districtLoad";

const DELAY_MS = 2500;

/** A set whose disposal is watched; the real hold and release of the model cache act on it. */
function fakeSet() {
  const dispose = vi.fn();
  return { set: { dispose } as unknown as ModelSet, dispose };
}

/** A load that finishes when the test says so; every run that asks gets the same promise. */
function sharedLoad(set: ModelSet) {
  let finish: () => void = () => undefined;
  const promise = new Promise<ModelSet>((resolve) => {
    finish = () => resolve(set);
  });
  return {
    load: () => promise,
    finish: async () => {
      finish();
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

/** Lets the download of the runs so far start (it waits for the next task). */
const startDownloads = () => vi.advanceTimersByTimeAsync(0);
/** Lets a cancelled run give its hold back (two tasks later; a nested fake timer takes 1 ms). */
const settle = () => vi.advanceTimersByTimeAsync(2);

function run(load: () => Promise<ModelSet>) {
  const onReady = vi.fn();
  const onFailed = vi.fn();
  const idle: (() => void)[] = [];
  const cancel = startDistrictLoad({
    load,
    hold: holdModelSet,
    release: releaseModelSet,
    delayMs: DELAY_MS,
    whenIdle: (task) => {
      idle.push(task);
      return () => idle.splice(idle.indexOf(task), 1);
    },
    onReady,
    onFailed,
  });
  const goIdle = () => idle.splice(0).forEach((task) => task());
  return { cancel, onReady, onFailed, goIdle };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("startDistrictLoad", () => {
  it("does not start the download in the task that shows the square", async () => {
    const load = vi.fn(() => new Promise<ModelSet>(() => undefined));
    const { cancel } = run(load);
    expect(load).not.toHaveBeenCalled();
    await startDownloads();
    expect(load).toHaveBeenCalledTimes(1);
    cancel();
  });

  it("says when the models could not be loaded, unless it was cancelled", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const load = () => Promise.reject(new Error("offline"));
    const failed = run(load);
    const cancelled = run(load);
    await startDownloads();
    cancelled.cancel();
    expect(failed.onFailed).toHaveBeenCalledOnce();
    expect(failed.onReady).not.toHaveBeenCalled();
    failed.cancel();
    const late = run(() => new Promise((_, reject) => setTimeout(() => reject(new Error("x")), 5)));
    await startDownloads();
    late.cancel();
    await vi.advanceTimersByTimeAsync(10);
    expect(late.onFailed).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("asks for nothing when it is cancelled at once (the effect run twice)", async () => {
    const load = vi.fn(() => new Promise<ModelSet>(() => undefined));
    run(load).cancel();
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    expect(load).not.toHaveBeenCalled();
  });

  it("waits for the pause when the models come first, then for an idle moment", async () => {
    const { set, dispose } = fakeSet();
    const { load, finish } = sharedLoad(set);
    const { cancel, onReady, goIdle } = run(load);
    await finish();
    goIdle();
    expect(onReady).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    expect(onReady).not.toHaveBeenCalled();
    goIdle();
    expect(onReady).toHaveBeenCalledExactlyOnceWith(set);
    cancel();
    expect(dispose).not.toHaveBeenCalled();
    await settle();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("waits for the models when the pause ends first", async () => {
    const { set } = fakeSet();
    const { load, finish } = sharedLoad(set);
    const { cancel, onReady, goIdle } = run(load);
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    goIdle();
    expect(onReady).not.toHaveBeenCalled();
    await finish();
    goIdle();
    expect(onReady).toHaveBeenCalledExactlyOnceWith(set);
    cancel();
    await settle();
  });

  it("frees a set that arrives after the run was cancelled, and builds nothing", async () => {
    const { set, dispose } = fakeSet();
    const { load, finish } = sharedLoad(set);
    const { cancel, onReady, goIdle } = run(load);
    await startDownloads();
    cancel();
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    await finish();
    await settle();
    goIdle();
    expect(onReady).not.toHaveBeenCalled();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("builds nothing when cancelled after the load and before the idle moment", async () => {
    const { set, dispose } = fakeSet();
    const { load, finish } = sharedLoad(set);
    const { cancel, onReady, goIdle } = run(load);
    await finish();
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    cancel();
    cancel();
    goIdle();
    expect(onReady).not.toHaveBeenCalled();
    await settle();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("keeps the set for a run that replaces one still loading (the effect run again)", async () => {
    const { set, dispose } = fakeSet();
    const { load, finish } = sharedLoad(set);
    const first = run(load);
    await startDownloads();
    first.cancel();
    const second = run(load);
    await finish();
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    second.goIdle();
    expect(dispose).not.toHaveBeenCalled();
    expect(first.onReady).not.toHaveBeenCalled();
    expect(second.onReady).toHaveBeenCalledTimes(1);
    second.cancel();
    await settle();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("keeps the set for a run of the same tier that follows a built one at once", async () => {
    const { set, dispose } = fakeSet();
    const { load, finish } = sharedLoad(set);
    const first = run(load);
    await finish();
    first.cancel();
    const second = run(load);
    await settle();
    expect(dispose).not.toHaveBeenCalled();
    second.cancel();
    await settle();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("frees the old tier's set on a tier change and keeps the new one", async () => {
    const low = fakeSet();
    const high = fakeSet();
    const lowLoad = sharedLoad(low.set);
    const highLoad = sharedLoad(high.set);
    const first = run(lowLoad.load);
    await lowLoad.finish();
    first.cancel();
    const second = run(highLoad.load);
    await highLoad.finish();
    await settle();
    expect(low.dispose).toHaveBeenCalledTimes(1);
    expect(high.dispose).not.toHaveBeenCalled();
    second.cancel();
    await settle();
    expect(high.dispose).toHaveBeenCalledTimes(1);
  });
});
