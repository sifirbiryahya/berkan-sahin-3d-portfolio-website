import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState, type RefObject } from "react";
import {
  CubeCamera,
  CubeRefractionMapping,
  FogExp2,
  MeshBasicMaterial,
  PlaneGeometry,
  Texture,
  Vector3,
  WebGLCubeRenderTarget,
  type Camera,
  type Group,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from "three";

import { ROOM_WINDOW_VIEW } from "@/config/interiorRooms";
import { ENVIRONMENT, LIGHTING } from "@/config/lighting";
import type { QualityTier } from "@/config/quality";
import type { HouseId } from "@/config/routes";
import { useSceneStore } from "@/store/scene";

import { ROOM_ANCHORS, type WindowViewMarker } from "../builders/parts/room/kit";
import { ENVIRONMENT_VERSION_KEY, SQUARE_ENVIRONMENT_KEY } from "../world/SceneEnvironment";
import {
  PARALLEL_COMPILE_EXTENSION,
  compileInto,
  programsReady,
  stageOf,
} from "../core/precompile";
import type { DayState } from "../world/timeOfDay";
import { windowViewPose, type WindowViewPose } from "./windowViewPose";
import { windowViewTarget } from "./windowViewTarget";

/** The glass of one window: where it is (room frame) and its size. */
interface Pane {
  marker: Object3D;
  geometry: PlaneGeometry;
}

const INTO_ROOM = new Vector3(0, 0, 1);

function isMarker(data: unknown): data is WindowViewMarker {
  if (typeof data !== "object" || data === null) return false;
  const { width, height } = data as Record<string, unknown>;
  return typeof width === "number" && typeof height === "number";
}

/** The window-view markers the room's build carries (`buildWindow` in a walkable room). */
function panesOf(group: Group): Pane[] {
  const panes: Pane[] = [];
  group.traverse((object) => {
    if (object.name !== ROOM_ANCHORS.windowView || !isMarker(object.userData)) return;
    panes.push({
      marker: object,
      // Subdivided: the direction to the outside is worked out per vertex and interpolated.
      geometry: new PlaneGeometry(
        object.userData.width,
        object.userData.height,
        ROOM_WINDOW_VIEW.paneSegments,
        ROOM_WINDOW_VIEW.paneSegments,
      ),
    });
  });
  return panes;
}

/**
 * Where the view is: it should be drawn (again), its shaders are compiling, they are ready, or it
 * is drawn.
 */
type ViewStep = "due" | "compiling" | "compiled" | "drawn";

/** What a capture needs. */
interface ViewState {
  target: WebGLCubeRenderTarget;
  camera: CubeCamera;
  fog: FogExp2;
  step: ViewStep;
  /** The square environment the view was last drawn with (`ENVIRONMENT_VERSION_KEY`). */
  version: number;
}

/** The glass, and the picture it shows now: the last one drawn, while a new one is on its way. */
interface Glass {
  material: MeshBasicMaterial;
  shown: WebGLCubeRenderTarget | null;
}

/** Puts a drawn picture on the glass and frees the one it replaces. */
function showOnGlass(glass: Glass, target: WebGLCubeRenderTarget): void {
  if (glass.shown === target) return;
  glass.shown?.dispose();
  glass.shown = target;
  glass.material.envMap = target.texture;
}

/** The environment map the square is lit with while the room is shown (the scene's own is the room's). */
function squareEnvironmentOf(scene: Scene): Texture | null {
  const environment: unknown = scene.userData[SQUARE_ENVIRONMENT_KEY];
  return environment instanceof Texture ? environment : null;
}

/**
 * Compiles the square's shaders for the cube map in parallel. The square's programs for the canvas
 * do not serve it (`core/precompile`), and without this the capture waits for some thirty of them,
 * one after another: a freeze of over three seconds.
 */
async function compileSquare(
  gl: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  squareGroup: Group,
  state: ViewState,
): Promise<void> {
  if (!gl.extensions.has(PARALLEL_COMPILE_EXTENSION)) return;
  const wasShown = squareGroup.visible;
  // Its lights count only while it is shown.
  squareGroup.visible = true;
  try {
    const environment = squareEnvironmentOf(scene) ?? scene.environment;
    const stage = stageOf([squareGroup], { fog: state.fog, environment });
    compileInto(gl, state.camera.renderTarget, stage, camera);
  } catch {
    // The capture then compiles what is missing itself.
    return;
  } finally {
    squareGroup.visible = wasShown;
  }
  await programsReady(gl);
}

/**
 * Draws the square into the view's cube map: everything else on the scene (the room, its lights,
 * the character) is hidden meanwhile, the square shown, and the fog and background of its time of
 * day put back for the render.
 */
function captureSquare(
  gl: WebGLRenderer,
  scene: Scene,
  squareGroup: Group,
  state: ViewState,
  day: DayState,
): void {
  const hidden: Object3D[] = [];
  for (const child of scene.children) {
    if (child === squareGroup || !child.visible) continue;
    child.visible = false;
    hidden.push(child);
  }
  const wasShown = squareGroup.visible;
  squareGroup.visible = true;
  const { fog, background, environment, environmentIntensity } = scene;
  state.fog.color.copy(day.live.fog);
  scene.fog = state.fog;
  scene.background = state.fog.color;
  const squareEnvironment = squareEnvironmentOf(scene);
  if (squareEnvironment !== null) {
    scene.environment = squareEnvironment;
    scene.environmentIntensity = ENVIRONMENT.intensity.square;
  }
  // The first face's render would use up a shadow update the room asked for (autoUpdate is off).
  const shadowUpdate = gl.shadowMap.needsUpdate;
  try {
    state.camera.update(gl, scene);
  } finally {
    gl.shadowMap.needsUpdate = shadowUpdate;
    scene.fog = fog;
    scene.background = background;
    scene.environment = environment;
    scene.environmentIntensity = environmentIntensity;
    squareGroup.visible = wasShown;
    for (const child of hidden) child.visible = true;
  }
}

/**
 * Draws the view when it is due, after its shaders have compiled: once the scene is ready, again after a lost context, and whenever
 * the square has a new environment (the first real one, and each time of day after).
 */
function captureIfDue(
  gl: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  squareGroup: Group,
  state: ViewState,
  day: DayState,
  pose: WindowViewPose,
  glass: Glass,
): void {
  const { status, contextLost } = useSceneStore.getState();
  if (status !== "ready" || contextLost) return;
  const version: unknown = scene.userData[ENVIRONMENT_VERSION_KEY];
  const current = typeof version === "number" ? version : 0;
  if (state.step === "drawn" && current !== state.version) state.step = "due";
  if (state.step === "due") {
    state.step = "compiling";
    void compileSquare(gl, scene, camera, squareGroup, state).then(() => {
      // A context lost meanwhile has asked for the whole again.
      if (state.step === "compiling") state.step = "compiled";
    });
  }
  if (state.step !== "compiled") return;
  state.step = "drawn";
  state.version = current;
  // Set here, not in an effect: the first frame may come before the effects have run.
  const { position } = pose;
  state.camera.position.set(position.x, position.y, position.z);
  state.camera.updateMatrixWorld(true);
  // three turns the sampled direction by the inverse of this: the room's +z becomes the house's
  // facing in the square.
  glass.material.envMapRotation.set(0, -pose.yawRad, 0);
  captureSquare(gl, scene, squareGroup, state, day);
  showOnGlass(glass, state.target);
}

export interface WindowViewProps {
  /** The room's build: its window markers say where the glass goes. */
  group: Group;
  houseId: HouseId;
  /** The square's group (hidden while the room is shown): drawn once into the view. */
  square: RefObject<Group | null>;
  day: DayState;
  tier: QualityTier;
}

/**
 * The real view out of a walkable room's windows (docs/adr/0017). When the room opens, the square
 * is shown for one off-screen render: a cube camera standing just outside the house's wall behind
 * the window draws it into a cube map, with the square's own lights, sky, sea and the fog of the
 * time of day, while everything of the room is hidden. The glass is a plane that samples that map
 * along the line of sight (refraction with a ratio of 1 is the view direction itself), turned from
 * the room's frame to the square's, so walking past the window shows more of the outside, as a
 * window does. It is drawn once the scene is ready, again when the square gets a new environment
 * (the time of day) and after a lost context, each time after its shaders have compiled in parallel
 * (`compileSquare`; behind the door's light on the way in). A quality tier with another size of
 * picture leaves the old one on the glass until the new one is drawn. Nothing is drawn per frame.
 */
export function WindowView({ group, houseId, square, day, tier }: WindowViewProps) {
  const gl = useThree((state) => state.gl);
  const panes = useMemo(() => panesOf(group), [group]);

  // Two tiers with the same picture share it: only another size or format draws a new one.
  const { size, format, type } = windowViewTarget(tier, (name) => gl.extensions.has(name));
  const view = useMemo((): ViewState => {
    const target = new WebGLCubeRenderTarget(size, { format, type, generateMipmaps: false });
    target.texture.mapping = CubeRefractionMapping;
    const camera = new CubeCamera(ROOM_WINDOW_VIEW.nearM, ROOM_WINDOW_VIEW.farM, target);
    return {
      target,
      camera,
      fog: new FogExp2(LIGHTING.fog.color, LIGHTING.fog.density),
      step: "due",
      version: 0,
    };
  }, [size, format, type]);
  // Its shader needs a map of this kind from the start: the first picture's, still empty. The room
  // is held back until that one is drawn (`RoomReadySignal`).
  const [glass] = useState((): Glass => {
    const material = new MeshBasicMaterial({ envMap: view.target.texture, refractionRatio: 1 });
    material.color.setScalar(ROOM_WINDOW_VIEW.gain);
    return { material, shown: null };
  });

  // Where the view is taken from: the first window (a room's windows share one wall's outside).
  const pose = useMemo(() => {
    const first = panes[0];
    if (first === undefined) return null;
    const inward = INTO_ROOM.clone().applyQuaternion(first.marker.quaternion);
    return windowViewPose(houseId, first.marker.position, inward);
  }, [panes, houseId]);

  useEffect(() => {
    // A restored context has lost the cube map's picture: draw it again.
    return useSceneStore.subscribe((now, before) => {
      if (before.contextLost && !now.contextLost) view.step = "due";
    });
  }, [view]);

  useFrame(({ gl: renderer, scene, camera }) => {
    const squareGroup = square.current;
    if (pose === null || squareGroup === null) return;
    captureIfDue(renderer, scene, camera, squareGroup, view, day, pose, glass);
  });

  useEffect(
    () => () => {
      // Still on the glass: `showOnGlass` frees it when the next picture is drawn.
      if (glass.shown !== view.target) view.target.dispose();
    },
    [view, glass],
  );
  useEffect(
    () => () => {
      glass.shown?.dispose();
      glass.shown = null;
      glass.material.dispose();
    },
    [glass],
  );
  useEffect(
    () => () => {
      for (const pane of panes) pane.geometry.dispose();
    },
    [panes],
  );

  return (
    <>
      {panes.map((pane) => (
        <mesh
          key={pane.marker.uuid}
          geometry={pane.geometry}
          material={glass.material}
          position={pane.marker.position}
          quaternion={pane.marker.quaternion}
          dispose={null}
        />
      ))}
    </>
  );
}
