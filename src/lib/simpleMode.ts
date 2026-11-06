import {
  SIMPLE_MODE_MAX_DEVICE_MEMORY_GB,
  type ModeSetting,
  type SimpleReason,
} from "@/config/settings";

export interface SimpleModeInput {
  /** The browser can create a WebGL2 context. */
  webgl: boolean;
  /** `navigator.deviceMemory` in GB, or undefined where the browser does not tell. */
  deviceMemory: number | undefined;
  /** `navigator.connection.saveData`. */
  saveData: boolean;
  mode: ModeSetting;
}

/**
 * Why the square should start without the 3D scene, or null when it should start it.
 * - "simple" (the visitor's choice) always wins: the neutral explanation, never the failure text;
 * - without WebGL2 the scene cannot run whatever was asked: "unsupported" (a real limitation);
 * - "3d" (the visitor's choice) overrides the device heuristics below;
 * - "auto": little memory or the data saver is on: "device".
 */
export function simpleModeReason(input: SimpleModeInput): SimpleReason | null {
  if (input.mode === "simple") return "setting";
  if (!input.webgl) return "unsupported";
  if (input.mode === "3d") return null;
  const lowMemory =
    input.deviceMemory !== undefined && input.deviceMemory <= SIMPLE_MODE_MAX_DEVICE_MEMORY_GB;
  return lowMemory || input.saveData ? "device" : null;
}

export function shouldStartSimple(input: SimpleModeInput): boolean {
  return simpleModeReason(input) !== null;
}
