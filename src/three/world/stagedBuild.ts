/**
 * Runs a build as a sequence of small stages with a yield to the main thread in between, so no
 * single task blocks input or rendering for long (total blocking time). Pure and framework free:
 * the yield function and the clock are injectable, so it is testable without a browser.
 */

/** One slice of a build. `weight` is its relative cost, used for the progress fraction. */
export interface BuildStage<T> {
  name: string;
  weight: number;
  run: (target: T) => void;
}

/** Hands the main thread back to the browser; resolves when the build may continue. */
export type YieldFn = () => Promise<void>;

export interface StagedBuildOptions {
  /** Aborting stops the build before the next stage (the target keeps what was built so far). */
  signal?: AbortSignal | undefined;
  yieldToMain?: YieldFn | undefined;
  /** Called after each stage with the finished share of the total weight, 0..1 (1 at the end). */
  onProgress?: ((fraction: number) => void) | undefined;
  /** Milliseconds clock (default: `performance.now`). */
  now?: (() => number) | undefined;
}

export interface StagedBuildResult {
  /** False when the build was aborted before the last stage. */
  completed: boolean;
  stagesRun: number;
  /** Wall-clock time from start to end, yields included. */
  ms: number;
  /** Time spent inside the stages only. */
  busyMs: number;
}

interface SchedulerLike {
  yield?: () => Promise<void>;
}

/**
 * The best available way to give the main thread back: `scheduler.yield()` (continues first among
 * the queued tasks), else a MessageChannel message (no timer clamping), else `setTimeout(0)`.
 */
export function yieldToMain(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: SchedulerLike }).scheduler;
  if (typeof scheduler?.yield === "function") return scheduler.yield();
  if (typeof MessageChannel === "function") {
    return new Promise<void>((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        resolve();
      };
      channel.port2.postMessage(null);
    });
  }
  return new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** Total weight of the stages. */
export function totalWeight<T>(stages: readonly BuildStage<T>[]): number {
  return stages.reduce((sum, stage) => sum + stage.weight, 0);
}

/**
 * Runs the stages one after the other against `target`, yielding before every stage (so the caller
 * returns first, and a long build never holds the thread for more than one stage).
 * A stage that throws rejects the promise; an abort resolves with `completed: false`.
 */
export async function runStagedBuild<T>(
  target: T,
  stages: readonly BuildStage<T>[],
  options: StagedBuildOptions = {},
): Promise<StagedBuildResult> {
  const { signal, onProgress } = options;
  const yieldFn = options.yieldToMain ?? yieldToMain;
  const now = options.now ?? (() => performance.now());
  const total = totalWeight(stages);
  const started = now();
  let busyMs = 0;
  let doneWeight = 0;
  let stagesRun = 0;

  for (const stage of stages) {
    await yieldFn();
    if (signal?.aborted) {
      return { completed: false, stagesRun, ms: now() - started, busyMs };
    }
    const stageStart = now();
    stage.run(target);
    busyMs += now() - stageStart;
    stagesRun += 1;
    doneWeight += stage.weight;
    // The last stage reports exactly 1 (no floating point drift from the running sum).
    onProgress?.(stagesRun === stages.length || total <= 0 ? 1 : doneWeight / total);
  }

  if (stages.length === 0) onProgress?.(1);
  return { completed: true, stagesRun, ms: now() - started, busyMs };
}
