import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo } from "react";
import {
  BackSide,
  CircleGeometry,
  Color,
  CubeUVReflectionMapping,
  DataTexture,
  DoubleSide,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  UnsignedByteType,
  type IUniform,
  type Texture,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import { ENVIRONMENT, pmremTargetSize } from "@/config/lighting";
import type { QualityTier } from "@/config/quality";
import { MAX_FRAME_DT_S } from "@/config/scene";
import { useSceneStore } from "@/store/scene";

import { canRenderHalfFloat } from "../core/halfFloat";
import {
  createEnvironmentTimer,
  environmentDue,
  environmentSettled,
  stepEnvironmentTimer,
  type EnvironmentTimer,
} from "./environmentTimer";
import { startEnvironmentWarmup, type EnvironmentWarmup } from "./environmentWarmup";
import { applySkyDay, createSkyUniforms } from "./Sky";
import { SKY_FRAGMENT, SKY_VERTEX } from "./skyShader";
import type { DayState } from "./timeOfDay";

/** Where the square's environment waits on the scene while a room shows its own (`WindowView`). */
export const SQUARE_ENVIRONMENT_KEY = "squareEnvironment";
/**
 * Counts the square environments made so far (on the scene's `userData`): the window's view is
 * drawn again when it changes, so it is lit like the square it shows.
 */
export const ENVIRONMENT_VERSION_KEY = "environmentVersion";

const SPHERE_SEGMENTS = { width: 32, height: 16 } as const;
const QUARTER_TURN = Math.PI / 2;
const RGBA = 4;
const BYTE_MAX = 255;

/** A small copy of the sky (same shader, its own uniforms) over a warm ground disc. */
function createSkyScene() {
  const scene = new Scene();
  const uniforms = createSkyUniforms();
  const sky = new Mesh(
    new SphereGeometry(ENVIRONMENT.sceneRadius, SPHERE_SEGMENTS.width, SPHERE_SEGMENTS.height),
    new ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms,
      side: BackSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  // Below the horizon the light that comes back is the plaza's and the land's, not the sky's.
  const groundMaterial = new MeshBasicMaterial({ color: ENVIRONMENT.ground, side: DoubleSide });
  const ground = new Mesh(
    new CircleGeometry(ENVIRONMENT.sceneRadius, SPHERE_SEGMENTS.width),
    groundMaterial,
  );
  ground.rotation.x = -QUARTER_TURN;
  ground.position.y = -ENVIRONMENT.groundDepth;
  scene.add(sky, ground);
  return { scene, uniforms, meshes: [sky, ground], groundColor: groundMaterial.color };
}

/** Luminance weights of linear sRGB (Rec. 709). */
const LUMA = { r: 0.2126, g: 0.7152, b: 0.0722 } as const;
const grey = new Color();
const nightGround = new Color();

/** Pulls a colour towards the grey of its own brightness, keeping `share` of its saturation. */
function dull(color: Color, share: number): void {
  const luma = color.r * LUMA.r + color.g * LUMA.g + color.b * LUMA.b;
  color.lerp(grey.setScalar(luma), 1 - share);
}

/**
 * The sky of the copy without its sun disc and halo (the sun's light is the directional light's),
 * and with its colours dulled (`ENVIRONMENT.skyColorShare`): the light it sends back keeps the
 * sky's brightness but not its blue, so shadows stay neutral and dark reds stay red.
 */
function applyEnvironmentSky(
  uniforms: Record<string, IUniform>,
  groundColor: Color,
  day: DayState,
): void {
  // The ground goes from its warm brown (by day) to a dark steel grey (at night).
  groundColor
    .set(ENVIRONMENT.ground)
    .lerp(nightGround.set(ENVIRONMENT.groundNight), day.live.night);
  applySkyDay(uniforms, day.live);
  for (const name of ["uSunStrength", "uHaloStrength", "uMoonHaloStrength"]) {
    const uniform = uniforms[name];
    if (uniform) uniform.value = 0;
  }
  for (const name of ["uHorizon", "uMiddle", "uZenith"]) {
    const value: unknown = uniforms[name]?.value;
    if (value instanceof Color) dull(value, ENVIRONMENT.skyColorShare);
  }
}

/**
 * A stand-in of the PMREM's exact size, one plain colour: the materials compile against it while
 * the scene loads (their programs depend on the environment's size, not its content), so the real
 * environment, made once the scene is up, drops in without a recompile.
 */
function createPlaceholder(cubeSize: number): DataTexture {
  const { width, height } = pmremTargetSize(cubeSize);
  const color = new Color(ENVIRONMENT.placeholder);
  const texel = [color.r, color.g, color.b, 1].map((channel) => Math.round(channel * BYTE_MAX));
  const data = new Uint8Array(width * height * RGBA);
  for (let i = 0; i < data.length; i += 1) data[i] = texel[i % RGBA] ?? BYTE_MAX;
  const texture = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  texture.mapping = CubeUVReflectionMapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Weights that keep different colour changes from cancelling out in the fingerprint. */
const KEY_WEIGHT = { horizonG: 3, zenithB: 7 } as const;

/** A fingerprint of what the sky looks like: the environment is made again when it changes. */
function dayKey(day: DayState): number {
  const { live } = day;
  return (
    live.skyHorizon.r +
    live.skyHorizon.g * KEY_WEIGHT.horizonG +
    live.skyZenith.b * KEY_WEIGHT.zenithB +
    live.skySunElevationDeg
  );
}

interface EnvironmentState {
  target: WebGLRenderTarget | null;
  key: number;
  timer: EnvironmentTimer;
  version: number;
}

/** The warm-up and the studio room it compiles for (the one the room's light is then made from). */
interface Warmup {
  compile: EnvironmentWarmup | null;
  room: RoomEnvironment;
}

interface EnvironmentResources {
  generator: PMREMGenerator;
  sky: ReturnType<typeof createSkyScene>;
  placeholder: DataTexture;
  /** Made on the square, once its own is (a room then opens without compiling anything). */
  room: WebGLRenderTarget | null;
  state: EnvironmentState;
  /** The compile of the shaders the light is made with: under way, or done and not yet used up. */
  warmup: Warmup | null;
  cubeSize: number;
  /** The renderer can draw half-float targets: without it the scene keeps the stand-in. */
  halfFloat: boolean;
}

/**
 * Drops the made environments (they are made again when due). After a lost context their GPU
 * copies are gone already: they are only let go (`release` false), not deleted.
 */
function forgetTargets(resources: EnvironmentResources, release = true): void {
  if (release) {
    resources.state.target?.dispose();
    resources.room?.dispose();
  }
  resources.state.target = null;
  resources.state.key = Number.NaN;
  resources.room = null;
  endWarmup(resources);
}

/** Starts the compile of the light's shaders (once), so making the light does not freeze a frame. */
function beginWarmup(gl: WebGLRenderer, resources: EnvironmentResources): Warmup {
  const room = new RoomEnvironment();
  const compile = startEnvironmentWarmup(gl, [resources.sky.scene, room], resources.cubeSize);
  return { compile, room };
}

function endWarmup(resources: EnvironmentResources): void {
  resources.warmup?.compile?.dispose();
  resources.warmup?.room.dispose();
  resources.warmup = null;
}

/**
 * May the light be made now? As soon as its shaders are compiled; where the browser cannot compile
 * them in parallel, once the scene has been up for `deferS` (the stall is then unavoidable, but
 * not on the way in). A light made before needs no waiting: its shaders are in use.
 */
function environmentReady(gl: WebGLRenderer, resources: EnvironmentResources): boolean {
  if (resources.room !== null) return true;
  resources.warmup ??= beginWarmup(gl, resources);
  const { compile } = resources.warmup;
  return compile === null ? environmentSettled(resources.state.timer) : compile.done;
}

/** The three.js studio room, filtered at the square's size (the programs stay as they are). */
function makeRoomEnvironment(
  resources: EnvironmentResources,
  room: RoomEnvironment,
): WebGLRenderTarget {
  return resources.generator.fromScene(room, 0, ENVIRONMENT.near, ENVIRONMENT.far, {
    size: resources.cubeSize,
  });
}

/** The stand-in on the scene: before the first compile, and while nothing better exists. */
function applyEnvironment(scene: Scene, resources: EnvironmentResources, mode: "square" | "room") {
  const square: Texture = resources.state.target?.texture ?? resources.placeholder;
  scene.userData[SQUARE_ENVIRONMENT_KEY] = square;
  scene.userData[ENVIRONMENT_VERSION_KEY] = resources.state.version;
  if (mode === "square") {
    scene.environment = square;
    scene.environmentIntensity = ENVIRONMENT.intensity.square;
  } else {
    scene.environment = resources.room?.texture ?? resources.placeholder;
    scene.environmentIntensity = ENVIRONMENT.intensity.room;
  }
}

/**
 * Makes the square's environment once the scene is up and the filter's shaders are compiled
 * (`environmentReady`), again when the sky has changed (at most every `regenerateS`), the room's
 * right after the first, and hands the scene the one its view needs.
 */
function updateEnvironment(
  gl: WebGLRenderer,
  scene: Scene,
  resources: EnvironmentResources,
  day: DayState,
  mode: "square" | "room",
  dt: number,
  usable: boolean,
): void {
  const { state, sky, generator, cubeSize } = resources;
  stepEnvironmentTimer(state.timer, dt, usable);
  if (usable && resources.halfFloat && environmentReady(gl, resources)) {
    const key = dayKey(day);
    const changed = Math.abs(key - state.key) > ENVIRONMENT.changeThreshold;
    if (environmentDue(state.timer, state.target !== null, changed)) {
      applyEnvironmentSky(sky.uniforms, sky.groundColor, day);
      const previous = state.target;
      state.target = generator.fromScene(sky.scene, 0, ENVIRONMENT.near, ENVIRONMENT.far, {
        size: cubeSize,
      });
      previous?.dispose();
      state.key = key;
      state.timer.sinceMadeS = 0;
      state.version += 1;
    } else if (resources.warmup !== null) {
      // A frame after the square's own: the room's, so a room opens with it ready.
      resources.room = makeRoomEnvironment(resources, resources.warmup.room);
      endWarmup(resources);
    }
  }
  applyEnvironment(scene, resources, mode);
}

export interface SceneEnvironmentProps {
  day: DayState;
  /**
   * The tier the world was built for, not the live one: the materials' programs depend on the size,
   * so an automatic step down would freeze a slow device to compile them all again.
   */
  buildTier: QualityTier;
  /** The square is shown (its sky lights the scene) or a room is (a dim, warm interior light). */
  mode: "square" | "room";
}

/**
 * Image-based light for the whole scene (docs/adr/0017): what the sky and the ground send back
 * onto every surface from every side, so a satin petal or a roof catches the sky like it would
 * outdoors, instead of a flat fill. Made from the sky itself (no download): a small copy of the sky
 * dome (without its sun: that is the directional light's) over a warm ground is filtered into a
 * PMREM, and made again (at most every `ENVIRONMENT.regenerateS`) while the time of day changes.
 * The filter's shader is heavy to compile, so the scene loads with a plain stand-in of the same
 * size (on the scene before the precompile); once it is up, the shader is compiled in parallel
 * (`environmentWarmup.ts`) and the real environment is made when that is done. A room gets the three.js studio "room" environment, dimmer, at the same size. The hemisphere
 * fill is scaled down to make room for it (`Lighting`). After a lost and restored WebGL context
 * everything is made again; a renderer that cannot draw half-float keeps the stand-in.
 */
export function SceneEnvironment({ day, buildTier, mode }: SceneEnvironmentProps) {
  const gl = useThree((state) => state.gl);
  const getState = useThree((state) => state.get);
  const cubeSize = ENVIRONMENT.size[buildTier];

  const resources = useMemo(
    (): EnvironmentResources => ({
      generator: new PMREMGenerator(gl),
      sky: createSkyScene(),
      placeholder: createPlaceholder(cubeSize),
      room: null,
      warmup: null,
      state: { target: null, key: Number.NaN, timer: createEnvironmentTimer(), version: 0 },
      cubeSize,
      halfFloat: canRenderHalfFloat(gl),
    }),
    [gl, cubeSize],
  );

  // Before the scene's precompile (a passive effect): the programs are built with the stand-in.
  useLayoutEffect(() => {
    applyEnvironment(getState().scene, resources, mode);
  }, [getState, resources, mode]);

  useEffect(() => {
    // A lost context takes the render targets with it: they are made again once it is back.
    const unsubscribe = useSceneStore.subscribe((now, before) => {
      if (!before.contextLost && now.contextLost) forgetTargets(resources, false);
    });
    return unsubscribe;
  }, [resources]);

  useEffect(
    () => () => {
      forgetTargets(resources);
      resources.placeholder.dispose();
      resources.generator.dispose();
      for (const mesh of resources.sky.meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      const { scene } = getState();
      scene.environment = null;
      delete scene.userData[SQUARE_ENVIRONMENT_KEY];
    },
    [resources, getState],
  );

  useFrame(({ gl: renderer, scene }, delta) => {
    const { status, contextLost } = useSceneStore.getState();
    updateEnvironment(
      renderer,
      scene,
      resources,
      day,
      mode,
      Math.min(delta, MAX_FRAME_DT_S),
      status === "ready" && !contextLost,
    );
  });

  return null;
}
