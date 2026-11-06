import { INTERACTION } from "@/config/interaction";

const FULL_TURN_RAD = Math.PI * 2;

/**
 * Opacity of the waiting ring `elapsedS` seconds after it was placed: it breathes around the base
 * opacity, or stays at it under reduced motion. Pure, so it can be tested without a renderer.
 */
export function queuedMarkerOpacity(elapsedS: number, reducedMotion: boolean): number {
  const { opacity, pulseAmplitude, pulsePeriodS } = INTERACTION.queuedMarker;
  if (reducedMotion) return opacity;
  return opacity + pulseAmplitude * Math.sin((FULL_TURN_RAD * elapsedS) / pulsePeriodS);
}
