import { PerformanceMonitor } from "@react-three/drei";
import { useEffect, useState } from "react";

import { automaticTier, type AutomaticStep } from "@/config/quality";
import {
  PERFORMANCE_BOUNDS,
  PERFORMANCE_FLIPFLOPS,
  PERFORMANCE_START_DELAY_MS,
} from "@/config/scene";
import { useSceneStore } from "@/store/scene";

import { useDeviceCapability } from "./deviceCapability";
import { readQualityPlan, useQualityPlan } from "./useQualityPlan";

function frameRateBounds(): [number, number] {
  return [PERFORMANCE_BOUNDS.low, PERFORMANCE_BOUNDS.high];
}

/**
 * Steps the quality tier down when the frame rate stays low and up when it stays high. Starts a
 * little after "ready". When the visitor locked a tier (the "Kalite" setting) there is nothing to
 * step, so the monitor is not mounted at all; with a `?quality=` override only the step down is
 * left (`qualityPlan`, docs/adr/0011 and 0012).
 */
export function QualityGuard() {
  const ready = useSceneStore((state) => state.status === "ready");
  const device = useDeviceCapability();
  const plan = useQualityPlan();
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!ready) return undefined;
    const timer = setTimeout(() => setArmed(true), PERFORMANCE_START_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setArmed(false);
    };
  }, [ready]);

  if (!armed || !(plan.allowStepUp || plan.allowStepDown)) return null;

  // The plan is read when the event comes, not when this render happened.
  const step = (kind: AutomaticStep) => () => {
    const { quality, touch, setQuality } = useSceneStore.getState();
    // A device without the memory or texture size for the composer stays on `medium`.
    const next = automaticTier(kind, quality, readQualityPlan(), touch, device);
    if (next !== quality) setQuality(next);
  };

  return (
    <PerformanceMonitor
      bounds={frameRateBounds}
      flipflops={PERFORMANCE_FLIPFLOPS}
      onDecline={step("decline")}
      onIncline={step("incline")}
      // Too many up/down swings: the device cannot hold `high`. Settle on `medium` (a tier below
      // that already has its own decline rule) and stop measuring.
      onFallback={step("fallback")}
    />
  );
}
