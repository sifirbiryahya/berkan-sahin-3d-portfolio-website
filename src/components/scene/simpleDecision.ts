import type { ModeSetting, SimpleReason } from "@/config/settings";
import { simpleModeReason } from "@/lib/simpleMode";
import { webgl2Supported } from "@/lib/webgl";
import { currentSettings } from "@/store/settings";

/** The non-standard Network Information API, which TypeScript's DOM types do not include. */
interface NavigatorHints {
  deviceMemory?: unknown;
  connection?: { saveData?: unknown } | undefined;
}

/** Reads what the browser says about the device; whatever is missing or oddly typed counts as unknown. */
function readDeviceHints(): { deviceMemory: number | undefined; saveData: boolean } {
  if (typeof navigator === "undefined") return { deviceMemory: undefined, saveData: false };
  // Read as unknown values: a browser may leave them out or (in tests) put anything there.
  const hints: NavigatorHints = Object(navigator);
  const memory = hints.deviceMemory;
  return {
    deviceMemory: typeof memory === "number" ? memory : undefined,
    saveData: hints.connection?.saveData === true,
  };
}

/**
 * Should the square run without the 3D scene right now? Reads the saved settings, the device hints
 * and WebGL2 (cached). The one place SceneHost, the early scene download and the navigation
 * glue ask, so they always agree. Client only.
 */
export function simpleReasonForMode(mode: ModeSetting): SimpleReason | null {
  return simpleModeReason({ webgl: webgl2Supported(), mode, ...readDeviceHints() });
}

export function currentSimpleReason(): SimpleReason | null {
  return simpleReasonForMode(currentSettings().mode);
}

/** Simple mode in the visitor's sense (chosen or started by itself), not a missing WebGL2. */
export function isSimpleModeReason(reason: SimpleReason | null): boolean {
  return reason === "setting" || reason === "device";
}
