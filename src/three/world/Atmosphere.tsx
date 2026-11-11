import { ROOM_LIGHT } from "@/config/interiorRooms";
import { LIGHTING } from "@/config/lighting";

export interface AtmosphereProps {
  /**
   * "room": a walkable interior is on the screen (docs/adr/0013). There is no fog indoors and what
   * lies beyond the open walls is the dark of the house. One component sets the background for both
   * views: two of them attaching to the same scene property would undo each other.
   */
  mode?: "square" | "room";
}

/**
 * On the square: exponential fog tinted like the horizon, and the same colour as the scene
 * background, so far scenery melts into the sky without a seam.
 */
export function Atmosphere({ mode = "square" }: AtmosphereProps) {
  if (mode === "room") {
    return <color key="room" attach="background" args={[ROOM_LIGHT.background]} />;
  }
  return (
    <>
      <color key="square" attach="background" args={[LIGHTING.fog.color]} />
      <fogExp2 attach="fog" args={[LIGHTING.fog.color, LIGHTING.fog.density]} />
    </>
  );
}
