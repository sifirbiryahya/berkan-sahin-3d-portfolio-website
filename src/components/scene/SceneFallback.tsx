import { ButtonLink } from "@/components/ui/ButtonLink";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { HOUSES } from "@/config/routes";
import { SCENE_TEXT } from "@/config/scene";

/**
 * The 2D menu shown on "/" when WebGL2 is missing or the scene failed. The pages themselves do not
 * need 3D: these are plain links to the four interior pages.
 */
export function SceneFallback() {
  return (
    <div className="fixed inset-x-0 bottom-0 z-(--z-raised) flex justify-center p-4">
      <GlassPanel
        as="section"
        aria-labelledby="scene-fallback-title"
        padding="lg"
        className="max-w-xl"
      >
        <h2 id="scene-fallback-title" className="font-serif text-xl font-semibold">
          {SCENE_TEXT.unsupportedTitle}
        </h2>
        <p className="mt-1 text-foreground-muted">{SCENE_TEXT.unsupportedBody}</p>
        <nav aria-label="Sayfalar" className="mt-4">
          <ul className="flex flex-wrap gap-3">
            {HOUSES.map((house) => (
              <li key={house.id}>
                <ButtonLink href={house.href} prefetch={false} variant="secondary">
                  {house.label}
                </ButtonLink>
              </li>
            ))}
          </ul>
        </nav>
      </GlassPanel>
    </div>
  );
}
