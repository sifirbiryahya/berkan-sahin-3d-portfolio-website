import { MAIN_CONTENT_ID, SITE } from "@/config/site";

/**
 * The 3D town square lives in the root layout (components/scene/SceneHost); this page holds the
 * accessible content that sits above it. `pointer-events-none` lets clicks reach the canvas.
 */
export default function SquarePage() {
  return (
    <main
      id={MAIN_CONTENT_ID}
      tabIndex={-1}
      className="pointer-events-none relative z-(--z-raised) flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center"
    >
      <h1 className="font-serif text-4xl font-semibold text-balance drop-shadow-lg sm:text-5xl">
        {SITE.name}
      </h1>
      <p className="text-lg drop-shadow-lg">{SITE.tagline}</p>
    </main>
  );
}
