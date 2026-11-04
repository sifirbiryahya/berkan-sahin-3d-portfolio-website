import { LIGHTING } from "@/config/lighting";

/**
 * Exponential fog tinted like the horizon, and the same colour as the scene background, so far
 * scenery melts into the sky without a seam.
 */
export function Atmosphere() {
  return (
    <>
      <color attach="background" args={[LIGHTING.fog.color]} />
      <fogExp2 attach="fog" args={[LIGHTING.fog.color, LIGHTING.fog.density]} />
    </>
  );
}
