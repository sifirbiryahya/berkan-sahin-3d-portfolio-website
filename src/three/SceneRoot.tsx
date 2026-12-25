"use client";

import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useState } from "react";
import { ACESFilmicToneMapping, NeutralToneMapping } from "three";

import { CAMERA } from "@/config/camera";
import { LIGHTING } from "@/config/lighting";
import { QUALITY } from "@/config/quality";
import type { SceneView } from "@/config/scene";
import { SPAWN_POINT } from "@/config/world";
import { useSceneStore } from "@/store/scene";

import { Experience } from "./Experience";
import { rigPose } from "./camera/rigMath";
import { ContextLossGuard } from "./core/ContextLossGuard";
import { QualityController } from "./core/QualityController";
import { QualityGuard } from "./core/QualityGuard";
import { ProgressBridge } from "./core/ProgressBridge";
import { deferProgramDeletion } from "./core/programDeletion";
import { ReadySignal } from "./core/ReadySignal";
import { getProbe } from "./core/probe";
import { useDocumentVisible } from "./core/useDocumentVisible";

export interface SceneRootProps {
  /**
   * What the canvas shows: the square (on "/" with the 3D scene wanted), the walkable room of the
   * interior page the visitor is on (docs/adr/0013), or nothing: the canvas stays but is paused.
   */
  view: SceneView;
}

const TONE_MAPPING = {
  neutral: NeutralToneMapping,
  aces: ACESFilmicToneMapping,
} as const;

/** Where the camera starts (the rig takes over on the first frame). */
const START_POSE = rigPose(SPAWN_POINT, CAMERA.distance.default, CAMERA.referenceAspect);

/**
 * Entry point of the 3D chunk (the only module `components/scene/SceneLoader.tsx` imports). It owns
 * the persistent <Canvas>. The canvas is never unmounted on navigation; the frameloop decides
 * whether it draws: always on "/" and in a walkable room, never elsewhere (nor while simple mode is
 * on, which keeps the canvas for a way back, nor while a modal is open), while the tab is hidden or
 * the context is lost.
 */
export function SceneRoot({ view }: SceneRootProps) {
  const active = view !== "hidden";
  const visible = useDocumentVisible();
  const contextLost = useSceneStore((state) => state.contextLost);
  const quality = useSceneStore((state) => state.quality);
  const settings = QUALITY[quality];
  // MSAA cannot change once the context exists: the tier the scene started on decides it, whatever
  // the tier does later (docs/adr/0011, addendum). Also keeps the `gl` prop from changing.
  const [glOptions] = useState(() => ({
    antialias: settings.antialias,
    powerPreference: "high-performance" as const,
    alpha: false,
    toneMapping: TONE_MAPPING[LIGHTING.toneMapping],
    toneMappingExposure: LIGHTING.exposure,
  }));
  // A modal on top (the settings dialog) rests the loop too: nothing behind it can be used or seen well.
  const paused = useSceneStore((state) => state.paused);
  const running = active && visible && !contextLost && !paused;

  useEffect(() => {
    getProbe().frameloop = running ? "always" : "never";
  }, [running]);
  useEffect(() => {
    getProbe().quality = quality;
  }, [quality]);
  useEffect(() => {
    getProbe().view = view;
  }, [view]);

  return (
    <Canvas
      frameloop={running ? "always" : "never"}
      dpr={[1, settings.dprMax]}
      // Static shadows. (shadows={true} would select a map type that three 0.182 has removed.)
      shadows={settings.shadowMapSize > 0 ? { autoUpdate: false } : false}
      gl={glOptions}
      onCreated={({ gl }) => deferProgramDeletion(gl.getContext() as WebGL2RenderingContext)}
      camera={{
        position: [START_POSE.position.x, START_POSE.position.y, START_POSE.position.z],
        fov: CAMERA.fovDeg,
        near: CAMERA.near,
        far: CAMERA.far,
      }}
    >
      <ProgressBridge />
      <ContextLossGuard />
      <QualityController />
      <Suspense fallback={null}>
        <Experience tier={quality} view={view} />
        <ReadySignal />
      </Suspense>
      {running ? <QualityGuard /> : null}
    </Canvas>
  );
}
