import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SHADER_READY_POLL_MS } from "@/config/scene";

import { COMPLETION_STATUS, deferProgramDeletion, type ProgramContext } from "./programDeletion";

/** A context whose programs are done when the test says so; `null` stands for a lost context. */
function fakeContext(parallel = true) {
  const done = new Map<WebGLProgram, boolean | null>();
  const deleted = vi.fn();
  const gl = {
    getExtension: () => (parallel ? {} : null),
    getProgramParameter: (program: WebGLProgram, name: number) =>
      name === COMPLETION_STATUS ? (done.get(program) ?? null) : undefined,
    deleteProgram: deleted,
  } as unknown as ProgramContext;
  const program = (state: boolean | null): WebGLProgram => {
    const made = {} as WebGLProgram;
    done.set(made, state);
    return made;
  };
  return { gl, deleted, done, program };
}

describe("deferProgramDeletion", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("deletes a finished program at once", () => {
    const { gl, deleted, program } = fakeContext();
    deferProgramDeletion(gl);
    const finished = program(true);
    gl.deleteProgram(finished);
    expect(deleted).toHaveBeenCalledExactlyOnceWith(finished);
  });

  it("keeps a program that is still linking until it is done, then deletes it once", () => {
    const { gl, deleted, done, program } = fakeContext();
    deferProgramDeletion(gl);
    const slow = program(false);
    const slower = program(false);
    gl.deleteProgram(slow);
    gl.deleteProgram(slower);
    vi.advanceTimersByTime(SHADER_READY_POLL_MS * 5);
    expect(deleted).not.toHaveBeenCalled();

    done.set(slow, true);
    vi.advanceTimersByTime(SHADER_READY_POLL_MS);
    expect(deleted).toHaveBeenCalledExactlyOnceWith(slow);

    done.set(slower, true);
    vi.advanceTimersByTime(SHADER_READY_POLL_MS);
    expect(deleted).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not wait on a lost context, which never answers", () => {
    const { gl, deleted, done, program } = fakeContext();
    deferProgramDeletion(gl);
    gl.deleteProgram(program(null));
    expect(deleted).toHaveBeenCalledOnce();

    const caught = program(false);
    gl.deleteProgram(caught);
    done.set(caught, null);
    vi.advanceTimersByTime(SHADER_READY_POLL_MS);
    expect(deleted).toHaveBeenCalledTimes(2);
  });

  it("leaves the context alone where nothing links in parallel", () => {
    const { gl, deleted } = fakeContext(false);
    deferProgramDeletion(gl);
    expect(gl.deleteProgram).toBe(deleted);
  });
});
