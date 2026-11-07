"use client";

import { GlassPanel } from "@/components/ui/GlassPanel";
import { SCENE_TEXT } from "@/config/scene";
import { SIMPLE_TEXT } from "@/config/settings";
import { cx } from "@/lib/cx";
import { useSceneStore } from "@/store/scene";

import { isSimpleModeReason } from "./simpleDecision";

export interface SceneFallbackProps {
  /**
   * In the page flow (the simple mode menu places it) instead of a fixed panel above the bottom bar
   * (the failure notice, whose menu is the bar).
   */
  inline?: boolean;
}

/**
 * Explains why the square shows no 3D scene. Only a real failure (no WebGL2, a scene that crashed
 * or never loaded) says it "could not be opened"; simple mode, chosen or started by itself on a weak
 * device, gets a neutral note. The links to the pages are the menu of the page itself.
 */
export function SceneFallback({ inline = false }: SceneFallbackProps) {
  const reason = useSceneStore((state) => state.simpleReason);
  const simple = isSimpleModeReason(reason);
  const title = simple ? SIMPLE_TEXT.title : SCENE_TEXT.unsupportedTitle;
  const body = !simple
    ? SCENE_TEXT.unsupportedBody
    : reason === "device"
      ? SIMPLE_TEXT.bodyDevice
      : SIMPLE_TEXT.bodySetting;

  // The failure notice stands before the page in the document (the root layout), so a heading there
  // would come ahead of the h1 of the page: it is a plain labelled line. Inline (after the h1) it is an h2.
  const Title = inline ? "h2" : "p";
  const panel = (
    <GlassPanel
      as="section"
      aria-labelledby="scene-fallback-title"
      data-testid="scene-fallback"
      data-variant={simple ? "simple" : "failed"}
      padding="lg"
      className={cx("pointer-events-auto max-w-xl", inline && "w-full")}
    >
      <Title id="scene-fallback-title" className="font-serif text-xl font-semibold">
        {title}
      </Title>
      <p className="mt-1 text-foreground-muted">{body}</p>
    </GlassPanel>
  );
  if (inline) return panel;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-(--square-bar-offset) z-(--z-raised) flex max-h-[60dvh] justify-center overflow-y-auto p-4">
      {panel}
    </div>
  );
}
