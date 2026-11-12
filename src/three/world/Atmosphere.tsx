import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Color, FogExp2 } from "three";

import { ROOM_LIGHT } from "@/config/interiorRooms";
import { LIGHTING } from "@/config/lighting";

import type { DayState } from "./timeOfDay";

export interface AtmosphereProps {
  /**
   * "room": a walkable interior is on the screen (docs/adr/0013). There is no fog indoors and what
   * lies beyond the open walls is the dark of the house. One component sets the background for both
   * views: two of them attaching to the same scene property would undo each other.
   */
  mode?: "square" | "room";
  /** The time of day: the fog and background colour of the square follow it. */
  day: DayState;
}

/** Copy the time of day's horizon colour into the background and the fog. */
function applyDay(background: Color | null, fog: FogExp2 | null, day: DayState): void {
  background?.copy(day.live.fog);
  fog?.color.copy(day.live.fog);
}

/**
 * On the square: exponential fog tinted like the horizon, and the same colour as the scene
 * background, so far scenery melts into the sky without a seam. Both follow the time of day.
 */
export function Atmosphere({ mode = "square", day }: AtmosphereProps) {
  const background = useRef<Color>(null);
  const fog = useRef<FogExp2>(null);
  useFrame(() => {
    if (mode === "square") applyDay(background.current, fog.current, day);
  });

  if (mode === "room") {
    return <color key="room" attach="background" args={[ROOM_LIGHT.background]} />;
  }
  return (
    <>
      <color key="square" ref={background} attach="background" args={[LIGHTING.fog.color]} />
      <fogExp2 ref={fog} attach="fog" args={[LIGHTING.fog.color, LIGHTING.fog.density]} />
    </>
  );
}
