"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useState } from "react";
import { ACESFilmicToneMapping, NeutralToneMapping } from "three";

import { CAMERA } from "@/config/camera";
import { LIGHTING } from "@/config/lighting";
import { QUALITY, lowerQuality, raiseQuality } from "@/config/quality";
import {
  PERFORMANCE_BOUNDS,
  PERFORMANCE_FLIPFLOPS,
  PERFORMANCE_START_DELAY_MS,
} from "@/config/scene";
import { SPAWN_POINT } from "@/config/world";
import { useSceneStore } from "@/store/scene";

import { Experience } from "./Experience";
import { rigPose } from "./camera/rigMath";
import { ContextLossGuard } from "./core/ContextLossGuard";
import { ProgressBridge } from "./core/ProgressBridge";
import { ReadySignal } from "./core/ReadySignal";
import { getProbe } from "./core/probe";
import { useDeviceCapability } from "./core/deviceCapability";
import { useDocumentVisible } from "./core/useDocumentVisible";

export interface SceneRootProps {
  /** True on "/": the scene renders. On every other route the canvas stays but is paused. */
  active: boolean;
}

const TONE_MAPPING = {
  neutral: NeutralToneMapping,
  aces: ACESFilmicToneMapping,
} as const;

/** Where the camera starts (the rig takes over on the first frame). */
const START_POSE = rigPose(SPAWN_POINT, CAMERA.distance.default, CAMERA.referenceAspect);

function frameRateBounds(): [number, number] {
  return [PERFORMANCE_BOUNDS.low, PERFORMANCE_BOUNDS.high];
}

/**
 * Steps the quality tier down when the frame rate stays low and up when it stays high. Starts a
 * little after "ready".
 */
function QualityGuard() {
  const ready = useSceneStore((state) => state.status === "ready");
  const device = useDeviceCapability();
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!ready) return undefined;
    const timer = setTimeout(() => setArmed(true), PERFORMANCE_START_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setArmed(false);
    };
  }, [ready]);

  if (!armed) return null;
  return (
    <PerformanceMonitor
      bounds={frameRateBounds}
      flipflops={PERFORMANCE_FLIPFLOPS}
      onDecline={() => {
        const { quality, setQuality } = useSceneStore.getState();
        setQuality(lowerQuality(quality));
      }}
      onIncline={() => {
        const { quality, touch, qualityOverride, setQuality } = useSceneStore.getState();
        // The visitor chose a tier in the URL: only the step down may change it.
        if (qualityOverride !== null) return;
        // A device without the memory or texture size for the composer stays on `medium`.
        setQuality(raiseQuality(quality, touch, device));
      }}
      // Too many up/down swings: the device cannot hold `high`. Settle on `medium` (a tier below
      // that already has its own decline rule) and stop measuring.
      onFallback={() => {
        const { quality, setQuality } = useSceneStore.getState();
        if (quality === "high") setQuality(lowerQuality(quality));
      }}
    />
  );
}

/**
 * Entry point of the 3D chunk (the only module `components/scene/SceneLoader.tsx` imports). It owns
 * the persistent <Canvas>. The canvas is never unmounted on navigation; the frameloop decides
 * whether it draws: always on "/", never elsewhere, while the tab is hidden or the context is lost.
 */
export function SceneRoot({ active }: SceneRootProps) {
  const visible = useDocumentVisible();
  const contextLost = useSceneStore((state) => state.contextLost);
  const quality = useSceneStore((state) => state.quality);
  const settings = QUALITY[quality];
  const running = active && visible && !contextLost;

  useEffect(() => {
    getProbe().frameloop = running ? "always" : "never";
  }, [running]);
  useEffect(() => {
    getProbe().quality = quality;
  }, [quality]);

  return (
    <Canvas
      frameloop={running ? "always" : "never"}
      dpr={[1, settings.dprMax]}
      // Static shadows. (shadows={true} would select a map type that three 0.182 has removed.)
      shadows={settings.shadowMapSize > 0 ? { autoUpdate: false } : false}
      gl={{
        antialias: settings.antialias,
        powerPreference: "high-performance",
        alpha: false,
        toneMapping: TONE_MAPPING[LIGHTING.toneMapping],
        toneMappingExposure: LIGHTING.exposure,
      }}
      camera={{
        position: [START_POSE.position.x, START_POSE.position.y, START_POSE.position.z],
        fov: CAMERA.fovDeg,
        near: CAMERA.near,
        far: CAMERA.far,
      }}
    >
      <ProgressBridge />
      <ContextLossGuard />
      <Suspense fallback={null}>
        <Experience tier={quality} active={active} />
        <ReadySignal />
      </Suspense>
      {running ? <QualityGuard /> : null}
    </Canvas>
  );
}
