import { CompassLogo } from "@/components/brand/CompassLogo";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { MAIN_CONTENT_ID, SITE } from "@/config/site";

/**
 * The 3D town square lives in the root layout (components/scene/SceneHost); this page holds the
 * accessible content that sits above it: the brand heading (docs/design/01, top left) and a soft
 * vignette. `pointer-events-none` lets clicks reach the canvas.
 */
export default function SquarePage() {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-(--z-base) bg-[radial-gradient(ellipse_at_center,transparent_55%,rgb(11_18_32/0.55)_100%)]"
      />
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="pointer-events-none relative z-(--z-raised) min-h-dvh p-4 sm:p-6"
      >
        <header>
          <GlassPanel padding="md" className="flex w-fit items-center gap-3">
            <CompassLogo className="size-11 shrink-0 text-secondary" />
            <div className="flex flex-col leading-tight">
              <h1 className="font-serif text-2xl font-semibold text-secondary">{SITE.name}</h1>
              <p className="text-sm text-foreground">{SITE.tagline}</p>
            </div>
          </GlassPanel>
        </header>
      </main>
    </>
  );
}
