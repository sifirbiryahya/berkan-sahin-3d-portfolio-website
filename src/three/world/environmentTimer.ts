import { ENVIRONMENT } from "@/config/lighting";

/**
 * When the image-based light is made (`SceneEnvironment`): counted in seconds that have passed, not
 * as moments of the frame clock. That clock starts again at 0 whenever the scene rests (the settings
 * panel, a hidden tab), and a remembered moment then lies in the future: the light would stay on the
 * old time of day for as long as the visitor had already been there.
 */
export interface EnvironmentTimer {
  /** How long the scene has been up (0 while it loads or its context is lost). */
  upS: number;
  /** How long ago the light was last made. */
  sinceMadeS: number;
}

export function createEnvironmentTimer(): EnvironmentTimer {
  return { upS: 0, sinceMadeS: 0 };
}

/** One frame of `dt` seconds; `usable`: the scene is ready and has its context. */
export function stepEnvironmentTimer(timer: EnvironmentTimer, dt: number, usable: boolean): void {
  timer.upS = usable ? timer.upS + dt : 0;
  timer.sinceMadeS += dt;
}

/** The scene has been up long enough for the filter's heavy shader. */
export function environmentSettled(timer: EnvironmentTimer): boolean {
  return timer.upS >= ENVIRONMENT.deferS;
}

/** The light must be made (again): there is none yet, or the sky has changed and the last one is old enough. */
export function environmentDue(timer: EnvironmentTimer, made: boolean, changed: boolean): boolean {
  return !made || (changed && timer.sinceMadeS >= ENVIRONMENT.regenerateS);
}
