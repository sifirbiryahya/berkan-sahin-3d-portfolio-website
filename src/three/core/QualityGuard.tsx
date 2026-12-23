import { PerformanceMonitor } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";

import { automaticTier, type AutomaticStep } from "@/config/quality";
import { PERFORMANCE_BOUNDS, PERFORMANCE_START_DELAY_MS } from "@/config/scene";
import { useSceneStore } from "@/store/scene";

import { useDeviceCapability } from "./deviceCapability";
import { createSwingCount, countSwing } from "./qualitySwings";
import { readQualityPlan, useQualityPlan } from "./useQualityPlan";

function frameRateBounds(): [number, number] {
  return [PERFORMANCE_BOUNDS.low, PERFORMANCE_BOUNDS.high];
}

/**
 * Measures the frame rate and steps the tier. The swings between up and down are counted here:
 * drei's own `flipflops` counts every good window as one, so a computer that holds `high` without
 * trouble would be taken off it after four of them. After too many real swings the tier stays where
 * it is stable (a last step down still counts) and nothing is measured any more.
 */
function TierMonitor() {
  const device = useDeviceCapability();
  const swings = useRef(createSwingCount());
  const [settled, setSettled] = useState(false);
  if (settled) return null;

  // The plan is read when the event comes, not when this render happened.
  const step = (kind: AutomaticStep): void => {
    const unstable = countSwing(swings.current, kind);
    if (unstable) setSettled(true);
    if (unstable && kind === "incline") return;
    const { quality, touch, setQuality } = useSceneStore.getState();
    // A device without the memory or texture size for the composer stays on `medium`.
    const next = automaticTier(kind, quality, readQualityPlan(), touch, device);
    if (next !== quality) setQuality(next);
  };

  return (
    <PerformanceMonitor
      bounds={frameRateBounds}
      onDecline={() => step("decline")}
      onIncline={() => step("incline")}
    />
  );
}

/**
 * Steps the quality tier down when the frame rate stays low and up when it stays high. Starts a
 * little after "ready". When the visitor locked a tier (the "Kalite" setting) there is nothing to
 * step, so the monitor is not mounted at all; with a `?quality=` override only the step down is
 * left (`qualityPlan`, docs/adr/0011 and 0012).
 */
export function QualityGuard() {
  const ready = useSceneStore((state) => state.status === "ready");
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
  return <TierMonitor />;
}
