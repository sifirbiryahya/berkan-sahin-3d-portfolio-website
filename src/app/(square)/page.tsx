import { MenuSkipLink } from "@/components/a11y/MenuSkipLink";
import { CompassLogo } from "@/components/brand/CompassLogo";
import { ControlHint } from "@/components/scene/ControlHint";
import { DistrictLabels } from "@/components/scene/DistrictLabels";
import { HouseLabels } from "@/components/scene/HouseLabels";
import { HomeMenu } from "@/components/scene/HomeMenu";
import { SquareRegion } from "@/components/scene/SquareRegion";
import { ActivityStatus } from "@/components/scene/ActivityStatus";
import { WalkStatus } from "@/components/scene/WalkStatus";
import { SettingsButton } from "@/components/settings/SettingsButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { MAIN_CONTENT_ID, SITE } from "@/config/site";

/**
 * The 3D town square lives in the root layout (components/scene/SceneHost); this page holds the
 * accessible content that sits above it: the brand heading (docs/design/01, top left), the
 * settings gear (top right), a text alternative of the square, the 2D menu to the interior pages
 * (a bar, or the card list in simple mode) and a soft vignette. `pointer-events-none` lets clicks reach the
 * canvas; the menu opts back in.
 */
export default function SquarePage() {
  return (
    <>
      <MenuSkipLink />
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-(--z-base) bg-[radial-gradient(ellipse_at_center,transparent_55%,rgb(11_18_32/0.55)_100%)]"
      />
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="pointer-events-none relative z-(--z-raised) min-h-svh p-4 sm:p-6"
      >
        <header>
          {/* pointer-events-auto: a click on the panel is a click on the panel, not on the scene behind it. */}
          <GlassPanel
            padding="md"
            className="pointer-events-auto flex w-fit max-w-[calc(100%-7.75rem)] items-center gap-3 sm:max-w-none"
          >
            <CompassLogo className="size-11 shrink-0 text-secondary" />
            <div className="flex flex-col leading-tight">
              <h1 className="font-serif text-2xl font-semibold text-secondary">{SITE.name}</h1>
              <p className="text-sm text-foreground">{SITE.tagline}</p>
            </div>
          </GlassPanel>
        </header>
        {/* The canvas is decorative (aria-hidden); this is its text alternative. */}
        <SquareRegion />
        {/*
          Top right. While a walk to a house is under way WalkStatus shows its "Vazgeç" button in the
          same corner: it sits below this one (see WalkStatus).
        */}
        <SettingsButton className="pointer-events-none fixed top-[max(1rem,var(--safe-top))] right-[max(1rem,var(--safe-right))] z-(--z-raised) sm:top-[max(1.5rem,var(--safe-top))] sm:right-[max(1.5rem,var(--safe-right))]" />
        <HouseLabels />
        <DistrictLabels />
        <ControlHint />
        <WalkStatus />
        <HomeMenu />
        {/* After the bar in the tab order: "Aletler" and "Kalk" float above its right end. */}
        <ActivityStatus />
      </main>
    </>
  );
}
