"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { GlassPanel } from "@/components/ui/GlassPanel";
import { INTERACTION, INTERACTION_TEXT } from "@/config/interaction";
import { cx } from "@/lib/cx";
import { useInteractionStore } from "@/store/interaction";
import { useSceneStore } from "@/store/scene";
import { useSettingsStore } from "@/store/settings";

function subscribePointer(onChange: () => void): () => void {
  const query = window.matchMedia(INTERACTION.hint.coarsePointerQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const isCoarsePointer = (): boolean =>
  window.matchMedia(INTERACTION.hint.coarsePointerQuery).matches;
const NEVER_COARSE_ON_SERVER = (): boolean => false;

/**
 * "Sağ tık → Hedef seç" (a finger: "Dokun → Hedef seç"): visible for the first ten seconds after the
 * scene is ready and fading as soon as the visitor gives a first walk command. Real text in the
 * page, not part of the 3D scene, and never in the way of a click.
 */
export function ControlHint() {
  const ready = useSceneStore((state) => state.status === "ready");
  const dismissed = useInteractionStore((state) => state.hintDismissed);
  // "Kontrol ipuçları" in the settings: switched off, the hint never shows.
  const hintsOn = useSettingsStore((state) => state.hints);
  const coarse = useSyncExternalStore(subscribePointer, isCoarsePointer, NEVER_COARSE_ON_SERVER);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (!ready) return undefined;
    const timer = setTimeout(() => setExpired(true), INTERACTION.hint.visibleMs);
    return () => clearTimeout(timer);
  }, [ready]);

  if (!ready || !hintsOn) return null;
  const visible = !dismissed && !expired;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--square-bar-offset)+0.5rem)] z-(--z-raised) flex justify-center px-4">
      <GlassPanel
        padding="none"
        data-testid="control-hint"
        data-visible={visible}
        aria-hidden={!visible}
        className={cx(
          "px-4 py-2 text-sm font-medium text-foreground transition-opacity duration-(--duration-slow) ease-out-soft",
          visible ? "opacity-100" : "opacity-0",
        )}
      >
        {coarse ? INTERACTION_TEXT.hintTouch : INTERACTION_TEXT.hintMouse}
      </GlassPanel>
    </div>
  );
}
