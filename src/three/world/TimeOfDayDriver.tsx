import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";

import { LIGHTING } from "@/config/lighting";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { CLOUDS } from "@/config/sky";
import { TIME_OF_DAY_TIMING } from "@/config/timeOfDay";
import { useSettingsStore } from "@/store/settings";

import { getProbe, type SceneProbe } from "../core/probe";
import { useReducedMotion } from "../core/useReducedMotion";
import { glassBloomGain, type MaterialSet } from "../materials/createMaterialSet";
import { applyNightGlow } from "../materials/nightGlow";
import { updateNightPool } from "../materials/nightPool";
import { applyNightSurfaces } from "./nightSurfaces";
import {
  aimDayState,
  hourForSetting,
  stepDayState,
  type DayState,
  type LivePalette,
} from "./timeOfDay";

export interface TimeOfDayDriverProps {
  day: DayState;
  materials: MaterialSet;
  /** The square is on the screen (not a room): only then does its look apply to shared state. */
  squareShown: boolean;
}

/**
 * The shared materials that follow the time of day: the warm glass of windows and lanterns (it is
 * unlit, so at night it outshines the lit walls), the sand and the planks (a night colour gain), the
 * fun fair's pictures (a faint glow at night), the night light pools of the districts, the far mountains and the clouds. A room shows
 * the glass as built, so it is put back while a room is on the screen.
 */
function applyMaterials(
  materials: MaterialSet,
  live: LivePalette,
  squareShown: boolean,
  flickerTime: number,
  flickerMoves: boolean,
): void {
  materials.glass.color.setScalar(squareShown ? live.glow * glassBloomGain(materials) : 1);
  // The night look of the sand and the planks, and the light pools of the districts (hidden by day).
  const night = squareShown ? live.night : 0;
  applyNightSurfaces(materials, night);
  applyNightGlow(night);
  updateNightPool(materials.nightPool, night, flickerTime, flickerMoves);
  materials.backdrop.color.copy(live.scenery);
  materials.cloud.color.copy(live.clouds).multiplyScalar(CLOUDS.gain);
}

/** The time of day for the end-to-end tests. */
function publishDay(probe: SceneProbe, day: DayState): void {
  probe.timeOfDay.hour = day.targetHour ?? 0;
  probe.timeOfDay.night = day.live.night;
}

/**
 * Keeps the time of day (`DayState`) aimed at what the visitor chose: the local clock (read every
 * `clockIntervalS`) or a fixed moment from the settings. A new aim blends over `blendS`, at once
 * under reduced motion. Every frame it advances the blend and applies the shared parts of the look
 * (materials, exposure); the lights, sky, sea and fog read `day.live` themselves. Renders nothing.
 */
export function TimeOfDayDriver({ day, materials, squareShown }: TimeOfDayDriverProps) {
  const setting = useSettingsStore((state) => state.timeOfDay);
  // Before the saved settings are read the store holds the defaults: aiming at those would blend
  // a saved "night" towards the clock and back (the state already starts at the saved choice).
  const hydrated = useSettingsStore((state) => state.hydrated);
  const reducedMotion = useReducedMotion();
  const sinceClock = useRef(0);
  const poolClock = useRef(0);

  useEffect(() => {
    if (!hydrated) return;
    aimDayState(day, hourForSetting(setting, new Date()), reducedMotion);
    sinceClock.current = 0;
  }, [day, setting, reducedMotion, hydrated]);

  useFrame(({ gl }, delta) => {
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    sinceClock.current += dt;
    if (hydrated && setting === "auto" && sinceClock.current >= TIME_OF_DAY_TIMING.clockIntervalS) {
      sinceClock.current = 0;
      aimDayState(day, hourForSetting(setting, new Date()), reducedMotion);
    }
    stepDayState(day, dt);
    // The pools' flicker clock stands still under reduced motion (and so does the flicker itself).
    if (!reducedMotion) poolClock.current += dt;
    applyMaterials(materials, day.live, squareShown, poolClock.current, !reducedMotion);
    gl.toneMappingExposure = squareShown ? day.live.exposure : LIGHTING.exposure;
    publishDay(getProbe(), day);
  }, FRAME_PRIORITY.timeOfDay);

  return null;
}
