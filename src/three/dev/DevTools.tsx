import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import Stats from "three/addons/libs/stats.module.js";

import { budgetDrawCalls, budgetTriangles } from "@/config/budget";
import type { QualityTier } from "@/config/quality";
import { DEV_TOOLS } from "@/config/scene";

/** What the overlay last measured; tests may read it (development builds only). */
export interface SceneRenderInfo {
  drawCalls: number;
  triangles: number;
}

declare global {
  interface Window {
    __sceneInfo?: SceneRenderInfo;
  }
}

/** Frame-rate graph plus draw-call and triangle counters, checked against the budget of the tier. */
function DevStats({ tier }: { tier: QualityTier }) {
  const callBudget = budgetDrawCalls(tier);
  const triangleBudget = budgetTriangles(tier);
  const gl = useThree((state) => state.gl);
  const frame = useRef(0);
  const warned = useRef(false);
  const stats = useRef<Stats | null>(null);
  const text = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const panel = new Stats();
    panel.dom.style.pointerEvents = "none";
    const label = document.createElement("div");
    label.style.cssText =
      "position:fixed;left:0;top:48px;z-index:99999;padding:2px 6px;font:11px monospace;color:#0f0;background:#000a;pointer-events:none";
    document.body.append(panel.dom, label);
    stats.current = panel;
    text.current = label;
    return () => {
      panel.dom.remove();
      label.remove();
      stats.current = null;
      text.current = null;
    };
  }, []);

  useFrame(() => {
    stats.current?.update();
    frame.current += 1;
    if (frame.current % DEV_TOOLS.statsEveryFrames !== 0) return;
    const { calls, triangles } = gl.info.render;
    window.__sceneInfo = { drawCalls: calls, triangles };
    if (text.current) {
      text.current.textContent = `calls ${calls} / ${callBudget}  tris ${triangles} / ${triangleBudget}`;
    }
    if (!warned.current && (calls > callBudget || triangles > triangleBudget)) {
      warned.current = true;
      console.warn(`Scene over budget: ${calls} draw calls, ${triangles} triangles`);
    }
  });

  return null;
}

export default function DevTools({ tier }: { tier: QualityTier }) {
  return (
    <>
      <DevStats tier={tier} />
    </>
  );
}
