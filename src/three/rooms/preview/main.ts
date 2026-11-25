import {
  HalfFloatType,
  NoToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  TextureLoader,
  WebGLRenderer,
  type Texture,
} from "three";
import {
  BlendFunction,
  BloomEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from "postprocessing";

import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import { ENVIRONMENT } from "@/config/lighting";
import { ROOM_MODEL_IDS } from "@/config/roomModels";
import { ROOM_IDS, ROOM_PRESETS, ROOM_RENDER, type RoomId } from "@/config/rooms";

import { createRoom } from "@/three/builders/createRoom";
import { countStats } from "@/three/builders/stats";
import {
  createMaterialSet,
  type LoadedTextures,
  type TextureMaps,
} from "@/three/materials/createMaterialSet";
import { configureTexture, listTextureFiles } from "@/three/materials/textures";
import { loadModels } from "@/three/models/loadModels";

import { createRoomLights } from "./lights";

/**
 * The offline render page (tools/interiors/index.html): builds the room named by `?room=` with
 * plain three.js, draws one frame through bloom, vignette, grain and tone mapping, and tells the
 * render script it may take the screenshot (`window.__renderReady`). Never imported by the Next app.
 */

export interface RenderStats {
  room: RoomId;
  triangles: number;
  calls: number;
  lights: number;
}

declare global {
  interface Window {
    __renderReady?: boolean;
    __renderError?: string;
    __renderStats?: RenderStats;
  }
}

function roomFromUrl(): RoomId {
  const id = new URLSearchParams(window.location.search).get("room") ?? "";
  const room = ROOM_IDS.find((candidate) => candidate === id);
  if (!room) throw new Error(`Unknown room "${id}" (use ${ROOM_IDS.join(", ")})`);
  return room;
}

async function loadTextures(anisotropy: number): Promise<LoadedTextures> {
  const loader = new TextureLoader();
  const files = listTextureFiles(true);
  const textures: Texture[] = await Promise.all(files.map((file) => loader.loadAsync(file.url)));
  const loaded: LoadedTextures = {};
  files.forEach((file, index) => {
    const texture = textures[index];
    if (!texture) return;
    configureTexture(texture, file.role, anisotropy);
    const entry: TextureMaps = loaded[file.name] ?? { color: texture };
    if (file.role === "color") entry.color = texture;
    else entry.normal = texture;
    loaded[file.name] = entry;
  });
  return loaded;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

async function render(): Promise<void> {
  const id = roomFromUrl();
  const preset = ROOM_PRESETS[id];
  const { width, height } = ROOM_RENDER;

  const renderer = new WebGLRenderer({
    antialias: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height);
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.setClearColor(ROOM_RENDER.background);
  document.body.appendChild(renderer.domElement);

  const anisotropy = Math.min(ROOM_RENDER.anisotropy, renderer.capabilities.getMaxAnisotropy());
  const materials = createMaterialSet(await loadTextures(anisotropy));
  // The glowing glass must pass the bloom threshold, like on the high tier of the square.
  materials.glass.color.multiplyScalar(ROOM_RENDER.glassGain * preset.lighting.exposure);

  const scene = new Scene();
  // The furniture models (docs/adr/0022), at the highest tier: the pictures are made once, offline.
  const models = await loadModels(ROOM_MODEL_IDS[id], undefined, "high");
  const room = createRoom({ preset }, materials, models);
  scene.add(room);
  // The same image-based light the live room has (SceneEnvironment "room" mode), on the furniture
  // only, so the pictures of the shell stay as they were tuned: metal and leather read as such.
  const environment = new PMREMGenerator(renderer);
  const roomEnvironment = new RoomEnvironment();
  const environmentMap = environment.fromScene(
    roomEnvironment,
    0,
    ENVIRONMENT.near,
    ENVIRONMENT.far,
  );
  for (const group of new Set(ROOM_MODEL_IDS[id].map((model) => models.atlasGroupOf(model)))) {
    const atlasMaterial = group === undefined ? undefined : models.atlasMaterial(group);
    if (atlasMaterial === undefined) continue;
    atlasMaterial.envMap = environmentMap.texture;
    atlasMaterial.envMapIntensity = ENVIRONMENT.intensity.room * ROOM_RENDER.furnitureEnvironment;
  }
  roomEnvironment.dispose();
  environment.dispose();
  const lights = createRoomLights(preset, room);
  for (const light of lights) scene.add(light);

  const camera = new PerspectiveCamera(
    preset.camera.fovDeg,
    width / height,
    ROOM_RENDER.camera.near,
    ROOM_RENDER.camera.far,
  );
  camera.position.set(preset.camera.position.x, preset.camera.position.y, preset.camera.position.z);
  camera.lookAt(preset.camera.target.x, preset.camera.target.y, preset.camera.target.z);

  const composer = new EffectComposer(renderer, {
    multisampling: ROOM_RENDER.multisampling,
    frameBufferType: HalfFloatType,
  });
  const { bloom, vignette } = ROOM_RENDER;
  const grain = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
  grain.blendMode.opacity.value = ROOM_RENDER.grain;
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(
    new EffectPass(
      camera,
      new BloomEffect({
        mipmapBlur: true,
        intensity: bloom.intensity,
        luminanceThreshold: bloom.luminanceThreshold,
        luminanceSmoothing: bloom.luminanceSmoothing,
        radius: bloom.radius,
        levels: bloom.levels,
      }),
      new VignetteEffect({ offset: vignette.offset, darkness: vignette.darkness }),
      grain,
      new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    ),
  );

  // Two frames: the first uploads textures and builds the shadow maps, the second is the picture.
  composer.render();
  await nextFrame();
  composer.render();
  await nextFrame();

  const stats = countStats(room);
  window.__renderStats = {
    room: id,
    triangles: stats.triangles,
    calls: stats.meshes,
    lights: lights.length,
  };
  window.__renderReady = true;
}

render().catch((error: unknown) => {
  window.__renderError = error instanceof Error ? error.message : String(error);
});
