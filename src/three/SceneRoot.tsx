"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useState } from "react";

import { QUALITY, lowerQuality } from "@/config/quality";
import {
  PERFORMANCE_BOUNDS,
  PERFORMANCE_FLIPFLOPS,
  PERFORMANCE_START_DELAY_MS,
  SPIKE,
} from "@/config/scene";
import { useSceneStore } from "@/store/scene";

import { ContextLossGuard } from "./core/ContextLossGuard";
import { ProgressBridge } from "./core/ProgressBridge";
import { ReadySignal } from "./core/ReadySignal";
import { getProbe } from "./core/probe";
import { useDocumentVisible } from "./core/useDocumentVisible";
import { SpikeScene } from "./SpikeScene";

export interface SceneRootProps {
  /** True on "/": the scene renders. On every other route the canvas stays but is paused. */
  active: boolean;
}

function frameRateBounds(): [number, number] {
  return [PERFORMANCE_BOUNDS.low, PERFORMANCE_BOUNDS.high];
}

/** Steps the quality tier down when the frame rate stays low. Starts a little after "ready". */
function QualityGuard() {
  const ready = useSceneStore((state) => state.status === "ready");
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

  return (
    <Canvas
      frameloop={running ? "always" : "never"}
      dpr={[1, settings.dprMax]}
      gl={{ antialias: settings.antialias, powerPreference: "high-performance", alpha: false }}
      camera={{ position: [0, 0, SPIKE.cameraDistance], fov: SPIKE.cameraFov }}
    >
      <ProgressBridge />
      <ContextLossGuard />
      <Suspense fallback={null}>
        <SpikeScene />
        <ReadySignal />
      </Suspense>
      {running ? <QualityGuard /> : null}
    </Canvas>
  );
}
