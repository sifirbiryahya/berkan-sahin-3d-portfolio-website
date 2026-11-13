import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, type RefObject } from "react";
import {
  CubeCamera,
  CubeRefractionMapping,
  FogExp2,
  HalfFloatType,
  MeshBasicMaterial,
  PlaneGeometry,
  Texture,
  Vector3,
  WebGLCubeRenderTarget,
  type Group,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from "three";

import { ROOM_WINDOW_VIEW } from "@/config/interiorRooms";
import { ENVIRONMENT, LIGHTING } from "@/config/lighting";
import type { QualityTier } from "@/config/quality";
import type { HouseId } from "@/config/routes";
import type { Vec3 } from "@/lib/geometry";
import { useSettingsStore } from "@/store/settings";

import { ROOM_ANCHORS, type WindowViewMarker } from "../builders/parts/room/kit";
import { SQUARE_ENVIRONMENT_KEY } from "../world/SceneEnvironment";
import type { DayState } from "../world/timeOfDay";
import { windowViewPose } from "./windowViewPose";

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
      geometry: new PlaneGeometry(object.userData.width, object.userData.height),
    });
  });
  return panes;
}

/** What a capture needs; `pending` is set when the view should be drawn (again). */
interface ViewState {
  camera: CubeCamera;
  fog: FogExp2;
  pending: boolean;
  timer: number;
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
  const squareEnvironment: unknown = scene.userData[SQUARE_ENVIRONMENT_KEY];
  if (squareEnvironment instanceof Texture) {
    scene.environment = squareEnvironment;
    scene.environmentIntensity = ENVIRONMENT.intensity.square;
  }
  try {
    state.camera.update(gl, scene);
  } finally {
    scene.fog = fog;
    scene.background = background;
    scene.environment = environment;
    scene.environmentIntensity = environmentIntensity;
    squareGroup.visible = wasShown;
    for (const child of hidden) child.visible = true;
  }
}

/** Draws the view when it is due (once on opening, and after a change of the time of day). */
function captureIfPending(
  gl: WebGLRenderer,
  scene: Scene,
  squareGroup: Group,
  state: ViewState,
  day: DayState,
  at: Vec3,
): void {
  if (!state.pending) return;
  state.pending = false;
  // Placed here, not in an effect: the first frame may come before the effects have run.
  state.camera.position.set(at.x, at.y, at.z);
  state.camera.updateMatrixWorld(true);
  captureSquare(gl, scene, squareGroup, state, day);
}

/** Ask for the view to be drawn again once a new time of day has blended in. */
function recaptureLater(state: ViewState): void {
  window.clearTimeout(state.timer);
  state.timer = window.setTimeout(() => {
    state.pending = true;
  }, ROOM_WINDOW_VIEW.recaptureDelayMs);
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
 * window does. It is drawn again when the time of day is changed. Nothing is drawn per frame.
 */
export function WindowView({ group, houseId, square, day, tier }: WindowViewProps) {
  const size = ROOM_WINDOW_VIEW.size[tier];
  const panes = useMemo(() => panesOf(group), [group]);

  const view = useMemo(() => {
    const target = new WebGLCubeRenderTarget(size, { type: HalfFloatType, generateMipmaps: false });
    target.texture.mapping = CubeRefractionMapping;
    const camera = new CubeCamera(ROOM_WINDOW_VIEW.nearM, ROOM_WINDOW_VIEW.farM, target);
    const material = new MeshBasicMaterial({ envMap: target.texture, refractionRatio: 1 });
    material.color.setScalar(ROOM_WINDOW_VIEW.gain);
    const state: ViewState = {
      camera,
      fog: new FogExp2(LIGHTING.fog.color, LIGHTING.fog.density),
      pending: true,
      timer: 0,
    };
    return { target, material, state };
  }, [size]);

  // Where the view is taken from: the first window (a room's windows share one wall's outside).
  const pose = useMemo(() => {
    const first = panes[0];
    if (first === undefined) return null;
    const inward = INTO_ROOM.clone().applyQuaternion(first.marker.quaternion);
    return windowViewPose(houseId, first.marker.position, inward);
  }, [panes, houseId]);

  useEffect(() => {
    if (pose === null) return;
    // three turns the sampled direction by the inverse of this: the room's +z becomes the house's
    // facing in the square.
    view.material.envMapRotation.set(0, -pose.yawRad, 0);
  }, [pose, view]);

  useEffect(() => {
    const { state } = view;
    const unsubscribe = useSettingsStore.subscribe((settings, previous) => {
      if (settings.timeOfDay !== previous.timeOfDay) recaptureLater(state);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(state.timer);
    };
  }, [view]);

  useFrame(({ gl, scene }) => {
    const squareGroup = square.current;
    const { state } = view;
    if (pose === null || squareGroup === null) return;
    captureIfPending(gl, scene, squareGroup, state, day, pose.position);
  });

  useEffect(
    () => () => {
      view.target.dispose();
      view.material.dispose();
    },
    [view],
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
          material={view.material}
          position={pane.marker.position}
          quaternion={pane.marker.quaternion}
          dispose={null}
        />
      ))}
    </>
  );
}
