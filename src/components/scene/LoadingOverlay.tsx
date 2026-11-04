"use client";

import { CompassLogo } from "@/components/brand/CompassLogo";
import { SCENE_TEXT } from "@/config/scene";
import { useSceneStore } from "@/store/scene";

/**
 * Shown on "/" while the 3D chunk and its assets load: a slowly turning compass and the progress.
 * The turning stops for visitors who prefer reduced motion.
 */
export function LoadingOverlay() {
  const progress = useSceneStore((state) => state.progress);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-(--z-overlay) flex flex-col items-center justify-center gap-4 bg-background text-secondary"
    >
      <CompassLogo className="size-20 animate-[spin_8s_linear_infinite] motion-reduce:animate-none" />
      <p className="text-sm text-foreground">
        {SCENE_TEXT.loading}
        {/* The percentage is visual only: announcing every step would flood a screen reader. */}
        <span aria-hidden>{progress > 0 ? ` %${progress}` : "…"}</span>
      </p>
    </div>
  );
}
