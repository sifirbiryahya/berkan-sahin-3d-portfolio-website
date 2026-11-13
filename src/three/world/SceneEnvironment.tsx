import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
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
  type Texture,
  type WebGLRenderTarget,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import { ENVIRONMENT } from "@/config/lighting";
import type { QualityTier } from "@/config/quality";
import { useSceneStore } from "@/store/scene";

import { applySkyDay, createSkyUniforms } from "./Sky";
import { SKY_FRAGMENT, SKY_VERTEX } from "./skyShader";
import type { DayState } from "./timeOfDay";

/** Where the square's environment waits on the scene while a room shows its own (`WindowView`). */
export const SQUARE_ENVIRONMENT_KEY = "squareEnvironment";

const SPHERE_SEGMENTS = { width: 32, height: 16 } as const;
const QUARTER_TURN = Math.PI / 2;
const RGBA = 4;
const BYTE_MAX = 255;
/** three's PMREM layout (`PMREMGenerator._allocateTargets`): three faces wide, four tall. */
const PMREM_WIDTH_FACES = 3;
const PMREM_HEIGHT_FACES = 4;
const PMREM_MIN_EDGE = 112;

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
  const ground = new Mesh(
    new CircleGeometry(ENVIRONMENT.sceneRadius, SPHERE_SEGMENTS.width),
    new MeshBasicMaterial({ color: ENVIRONMENT.ground, side: DoubleSide }),
  );
  ground.rotation.x = -QUARTER_TURN;
  ground.position.y = -ENVIRONMENT.groundDepth;
  scene.add(sky, ground);
  return { scene, uniforms, meshes: [sky, ground] };
}

/**
 * A stand-in of the PMREM's exact size, one plain colour: the materials compile against it while
 * the scene loads (their programs depend on the environment's size, not its content), so the real
 * environment, made once the scene is up, drops in without a recompile.
 */
function createPlaceholder(cubeSize: number): DataTexture {
  const width = PMREM_WIDTH_FACES * Math.max(cubeSize, PMREM_MIN_EDGE);
  const height = PMREM_HEIGHT_FACES * cubeSize;
  const color = new Color(ENVIRONMENT.placeholder);
  const data = new Uint8Array(width * height * RGBA);
  for (let i = 0; i < data.length; i += RGBA) {
    data.set(
      [color.r, color.g, color.b, 1].map((channel) => Math.round(channel * BYTE_MAX)),
      i,
    );
  }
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
  lastS: number;
  /** When the scene became ready (seconds of the frame clock); null while it loads. */
  readyS: number | null;
}

interface EnvironmentResources {
  generator: PMREMGenerator;
  sky: ReturnType<typeof createSkyScene>;
  placeholder: DataTexture;
  /** Made the first time a room is shown (not on the way to the square). */
  room: WebGLRenderTarget | null;
  state: EnvironmentState;
  cubeSize: number;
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
}

/**
 * Makes the square's environment once the scene has been up for `deferS` (the filter's shader is
 * heavy to compile: not on the way in), again when the sky has changed (at most every
 * `regenerateS`), and hands the scene the one its view needs.
 */
function updateEnvironment(
  scene: Scene,
  resources: EnvironmentResources,
  day: DayState,
  mode: "square" | "room",
  nowS: number,
  usable: boolean,
): void {
  const { state, sky, generator, cubeSize } = resources;
  if (!usable) {
    state.readyS = null;
  } else {
    state.readyS ??= nowS;
    const settled = nowS - state.readyS >= ENVIRONMENT.deferS;
    const key = dayKey(day);
    const changed = Math.abs(key - state.key) > ENVIRONMENT.changeThreshold;
    const due = state.target === null || (changed && nowS - state.lastS >= ENVIRONMENT.regenerateS);
    if (settled && due) {
      applySkyDay(sky.uniforms, day.live);
      const previous = state.target;
      state.target = generator.fromScene(sky.scene, 0, ENVIRONMENT.near, ENVIRONMENT.far, {
        size: cubeSize,
      });
      previous?.dispose();
      state.key = key;
      state.lastS = nowS;
    }
  }
  const square: Texture = state.target?.texture ?? resources.placeholder;
  scene.userData[SQUARE_ENVIRONMENT_KEY] = square;
  if (mode === "square") {
    scene.environment = square;
    scene.environmentIntensity = ENVIRONMENT.intensity.square;
    return;
  }
  if (resources.room === null && usable) {
    // The square's size: the materials keep the programs they have.
    resources.room = generator.fromScene(
      new RoomEnvironment(),
      0,
      ENVIRONMENT.near,
      ENVIRONMENT.far,
      { size: cubeSize },
    );
  }
  scene.environment = resources.room?.texture ?? resources.placeholder;
  scene.environmentIntensity = ENVIRONMENT.intensity.room;
}

export interface SceneEnvironmentProps {
  day: DayState;
  tier: QualityTier;
  /** The square is shown (its sky lights the scene) or a room is (a dim, warm interior light). */
  mode: "square" | "room";
}

/**
 * Image-based light for the whole scene (docs/adr/0017): what the sky and the ground send back
 * onto every surface from every side, so a satin petal or a roof catches the sky like it would
 * outdoors, instead of a flat fill. Made from the sky itself (no download): a small copy of the sky
 * dome over a warm ground is filtered into a PMREM, and made again (at most every
 * `ENVIRONMENT.regenerateS`) while the time of day changes. The filter's shader is heavy to
 * compile, so the scene loads with a plain stand-in of the same size and the real environment is
 * made a moment after it is up. A room gets the three.js studio "room" environment, dimmer, at the
 * same size. The hemisphere fill is scaled down to make room for it (`Lighting`). After a lost and
 * restored WebGL context everything is made again.
 */
export function SceneEnvironment({ day, tier, mode }: SceneEnvironmentProps) {
  const gl = useThree((state) => state.gl);
  const cubeSize = ENVIRONMENT.size[tier];

  const resources = useMemo(
    (): EnvironmentResources => ({
      generator: new PMREMGenerator(gl),
      sky: createSkyScene(),
      placeholder: createPlaceholder(cubeSize),
      room: null,
      state: { target: null, key: Number.NaN, lastS: -Infinity, readyS: null },
      cubeSize,
    }),
    [gl, cubeSize],
  );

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
    },
    [resources],
  );

  useFrame(({ scene, clock }) => {
    const { status, contextLost } = useSceneStore.getState();
    updateEnvironment(
      scene,
      resources,
      day,
      mode,
      clock.elapsedTime,
      status === "ready" && !contextLost,
    );
  });

  return null;
}
