/**
 * Console lines of the browser's GL stack that the quality spec must not count as problems.
 * Pure on purpose: it is unit-tested from `tests/e2e/glLog.test.ts`.
 */

/** Chromium's software GL driver talks about itself; that is not our code. */
const DRIVER_CHATTER = /GL Driver Message/i;

/**
 * Warnings of the HLSL compiler behind ANGLE (d3d11, real GPU runs): X4122 (sum of a lossy
 * float reduction may differ) and X4008 (floating point division by zero). Three.js relays the
 * program log as a console warning ("Program Info Log").
 */
const HLSL_WARNING = /\bwarning X(?:4122|4008)\b/i;
/**
 * A real compile error ("Shader Error", "ERROR:", HLSL "error Xnnnn") or a GL_INVALID line is
 * never ignored, even when a warning shares the message.
 */
const REAL_PROBLEM = /GL_INVALID|WebGL:|GL ERROR|\bERROR:|Shader Error|\berror X\d+/i;

/** True for a console line that is only driver chatter or a known harmless HLSL warning. */
export function isIgnorableGlLog(text: string): boolean {
  if (DRIVER_CHATTER.test(text)) return true;
  return HLSL_WARNING.test(text) && !REAL_PROBLEM.test(text);
}
