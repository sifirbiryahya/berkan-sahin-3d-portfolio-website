import { SHADER_READY_POLL_MS } from "@/config/scene";

import { PARALLEL_COMPILE_EXTENSION } from "./precompile";

/** `COMPLETION_STATUS_KHR` of KHR_parallel_shader_compile: false while a program is still linking. */
export const COMPLETION_STATUS = 0x91b1;

/** The slice of the context that is used (and replaced: `deleteProgram`). */
export type ProgramContext = Pick<
  WebGL2RenderingContext,
  "getExtension" | "getProgramParameter" | "deleteProgram"
>;

/**
 * Makes the context wait with deleting a program that is still being linked until it is done.
 *
 * The browser itself watches a program that links in parallel, and one that is deleted meanwhile
 * makes it write a GL error to the console at every look. That happens when a world is replaced
 * soon after its shaders started to compile (two quality changes in a row on a busy machine): its
 * materials are disposed, and three deletes their programs at once. The wait belongs here, the one
 * place all deletions pass, and costs only a program object that lives a moment longer.
 */
export function deferProgramDeletion(gl: ProgramContext): void {
  // Without the extension a program cannot be asked, and nothing links in parallel.
  if (gl.getExtension(PARALLEL_COMPILE_EXTENSION) === null) return;
  const deleteNow = gl.deleteProgram.bind(gl);
  const waiting = new Set<WebGLProgram>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  // A lost context answers null: only a clear "not yet" waits.
  const linking = (program: WebGLProgram) =>
    gl.getProgramParameter(program, COMPLETION_STATUS) === false;

  const sweep = () => {
    timer = null;
    for (const program of waiting) {
      if (linking(program)) continue;
      waiting.delete(program);
      deleteNow(program);
    }
    if (waiting.size > 0) timer = setTimeout(sweep, SHADER_READY_POLL_MS);
  };

  gl.deleteProgram = (program) => {
    if (program === null || !linking(program)) {
      deleteNow(program);
      return;
    }
    waiting.add(program);
    timer ??= setTimeout(sweep, SHADER_READY_POLL_MS);
  };
}
