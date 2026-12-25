import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ModelSet } from "../models/modelSet";
import { startTierDownload } from "./tierDownload";

/** A load that arrives (or fails) when the test says so. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

const set = (name: string) => ({ name }) as unknown as ModelSet;

/** Lets the promises and the deferred releases run. */
const settle = () => vi.advanceTimersByTimeAsync(10);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function start() {
  const square = deferred<ModelSet>();
  const districts = deferred<ModelSet>();
  const files = deferred<void>();
  const hold = vi.fn();
  const release = vi.fn();
  const onReady = vi.fn();
  const onFailed = vi.fn();
  const cancel = startTierDownload({
    models: () => [square.promise, districts.promise],
    files: () => files.promise,
    hold,
    release,
    onReady,
    onFailed,
  });
  return { square, districts, files, hold, release, onReady, onFailed, cancel };
}

describe("startTierDownload", () => {
  it("is ready only when every model set and file is in, and holds the sets", async () => {
    const run = start();
    run.square.resolve(set("square"));
    run.files.resolve();
    await settle();
    expect(run.onReady).not.toHaveBeenCalled();
    run.districts.resolve(set("districts"));
    await settle();
    expect(run.onReady).toHaveBeenCalledOnce();
    expect(run.hold).toHaveBeenCalledTimes(2);
    expect(run.release).not.toHaveBeenCalled();
  });

  it("gives the holds back when cancelled, a moment later", async () => {
    const run = start();
    run.square.resolve(set("square"));
    run.districts.resolve(set("districts"));
    run.files.resolve();
    await settle();
    run.cancel();
    expect(run.release).not.toHaveBeenCalled();
    await settle();
    expect(run.release).toHaveBeenCalledTimes(2);
  });

  it("frees what arrives after another tier was asked for, and is never ready", async () => {
    const run = start();
    run.cancel();
    run.square.resolve(set("square"));
    run.districts.resolve(set("districts"));
    run.files.resolve();
    await settle();
    expect(run.onReady).not.toHaveBeenCalled();
    expect(run.release).toHaveBeenCalledTimes(run.hold.mock.calls.length);
  });

  it("keeps the old world when a file cannot be had, and lets every set go", async () => {
    const run = start();
    run.square.resolve(set("square"));
    await settle();
    run.files.reject(new Error("offline"));
    await settle();
    run.districts.resolve(set("districts"));
    await settle();
    expect(run.onReady).not.toHaveBeenCalled();
    expect(run.onFailed).toHaveBeenCalledOnce();
    expect(run.hold).toHaveBeenCalledTimes(2);
    expect(run.release).toHaveBeenCalledTimes(2);
    run.cancel();
    await settle();
    expect(run.release).toHaveBeenCalledTimes(2);
  });
});
