import { REDUCED_MOTION_QUERY } from "@/config/scene";

/** Does the visitor ask for less motion? (False where it cannot be asked: the server, old tests.) */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(REDUCED_MOTION_QUERY).matches
    : false;
}
