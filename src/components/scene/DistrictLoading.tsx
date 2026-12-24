"use client";

import { GlassPanel } from "@/components/ui/GlassPanel";
import { ACTIVITY_TEXT } from "@/config/usables";
import { useActivityStore } from "@/store/activity";
import { useSceneStore } from "@/store/scene";

import { districtPending } from "./ActivityControls";

/**
 * "Bölge yükleniyor…" (stage 19): the districts are built after the square is on the screen, so a
 * quick visitor can stand in one that is not there yet. It takes the place of "Aletler" until the
 * district stands. The status region is always mounted, so its text is announced when it appears
 * (WCAG 4.1.3), once: it does not change while the visitor waits.
 */
export function DistrictLoading() {
  const ready = useSceneStore((state) => state.status === "ready");
  const pending = useActivityStore(districtPending);
  return (
    <div role="status" data-district-loading>
      {ready && pending ? (
        <GlassPanel padding="none" className="flex min-h-11 items-center px-3 py-2">
          <p className="text-sm text-foreground">
            {ACTIVITY_TEXT.districtLoading}
            <span className="sr-only"> {ACTIVITY_TEXT.districtLoadingHint}</span>
          </p>
        </GlassPanel>
      ) : null}
    </div>
  );
}
