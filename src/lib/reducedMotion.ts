import { REDUCED_MOTION_QUERY } from "@/config/scene";
import { resolveReducedMotion } from "@/lib/motionPreference";
import { currentSettings } from "@/store/settings";

/**
 * Does the visitor ask for less motion, through the operating system or the "Hareketi azalt"
 * setting? (False where it cannot be asked: the server, old tests.) For code that is not a React
 * component; components use `useMotionPreference`.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  const os =
    typeof window.matchMedia === "function"
      ? window.matchMedia(REDUCED_MOTION_QUERY).matches
      : false;
  return resolveReducedMotion({ os, setting: currentSettings().motion });
}
