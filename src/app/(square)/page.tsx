import { preload } from "react-dom";

import { CompassLogo } from "@/components/brand/CompassLogo";
import { ControlHint } from "@/components/scene/ControlHint";
import { EnteringOverlay } from "@/components/scene/EnteringOverlay";
import { HouseLabels } from "@/components/scene/HouseLabels";
import { SquareMenu } from "@/components/scene/SquareMenu";
import { WalkStatus } from "@/components/scene/WalkStatus";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { TEXTURES } from "@/config/materials";
import { MAIN_CONTENT_ID, SITE } from "@/config/site";

/**
 * The 3D town square lives in the root layout (components/scene/SceneHost); this page holds the
 * accessible content that sits above it: the brand heading (docs/design/01, top left), the 2D
 * menu to the interior pages and a soft vignette. `pointer-events-none` lets clicks reach the
 * canvas; the menu opts back in.
 */
export default function SquarePage() {
  // Start fetching the textures while the 3D chunk downloads. Only this page does it, so interior
  // pages keep downloading nothing 3D. (Colour maps only: touch devices skip the normal maps.)
  // `crossOrigin: "anonymous"` matches three's TextureLoader; without it the browser ignores the
  // preload and downloads every texture twice.
  for (const texture of Object.values(TEXTURES)) {
    preload(texture.color, { as: "image", crossOrigin: "anonymous" });
  }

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
          {/* pointer-events-auto: a click on the panel is a click on the panel, not on the scene behind it. */}
          <GlassPanel padding="md" className="pointer-events-auto flex w-fit items-center gap-3">
            <CompassLogo className="size-11 shrink-0 text-secondary" />
            <div className="flex flex-col leading-tight">
              <h1 className="font-serif text-2xl font-semibold text-secondary">{SITE.name}</h1>
              <p className="text-sm text-foreground">{SITE.tagline}</p>
            </div>
          </GlassPanel>
        </header>
        <HouseLabels />
        <ControlHint />
        <WalkStatus />
        <SquareMenu />
        <EnteringOverlay />
      </main>
    </>
  );
}
