import type { MotionSetting } from "@/config/settings";

/**
 * Does the page move less? The operating system's "reduce motion" request and the visitor's own
 * setting are two sources of one answer: either one asking for less motion is enough, and the
 * setting "system" means "follow the operating system".
 */
export function resolveReducedMotion(input: { os: boolean; setting: MotionSetting }): boolean {
  return input.setting === "reduce" || input.os;
}
