import { useThree } from "@react-three/fiber";
import { useMemo } from "react";

import type { DeviceCapability } from "@/config/quality";

/** `navigator.deviceMemory` is Chromium only and missing from the DOM typings. */
interface NavigatorWithMemory extends Navigator {
  deviceMemory?: number;
}

/** What the browser says about the device's memory in gigabytes (undefined when it does not). */
export function readDeviceMemoryGb(): number | undefined {
  if (typeof navigator === "undefined") return undefined;
  const memory = (navigator as NavigatorWithMemory).deviceMemory;
  return typeof memory === "number" && Number.isFinite(memory) ? memory : undefined;
}

/** The device facts the automatic step up to `high` looks at (the GPU's limit is read once). */
export function useDeviceCapability(): DeviceCapability {
  const maxTextureSize = useThree((state) => state.gl.capabilities.maxTextureSize);
  return useMemo(
    () => ({ deviceMemoryGb: readDeviceMemoryGb(), maxTextureSize }),
    [maxTextureSize],
  );
}
