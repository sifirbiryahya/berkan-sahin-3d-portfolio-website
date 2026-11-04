import { GlassPanel } from "@/components/ui/GlassPanel";
import { SCENE_TEXT } from "@/config/scene";

/**
 * Shown on "/" when WebGL2 is missing or the scene failed. It only explains; the links to the
 * pages are the always-present SquareMenu in the page itself.
 */
export function SceneFallback() {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-(--z-raised) flex max-h-[60dvh] justify-center overflow-y-auto p-4">
      <GlassPanel
        as="section"
        aria-labelledby="scene-fallback-title"
        padding="lg"
        className="pointer-events-auto max-w-xl"
      >
        <h2 id="scene-fallback-title" className="font-serif text-xl font-semibold">
          {SCENE_TEXT.unsupportedTitle}
        </h2>
        <p className="mt-1 text-foreground-muted">{SCENE_TEXT.unsupportedBody}</p>
      </GlassPanel>
    </div>
  );
}
