import { MAIN_CONTENT_ID, SITE } from "@/config/site";

/** Placeholder for the 3D town square (stages 4-8). */
export default function SquarePage() {
  return (
    <main
      id={MAIN_CONTENT_ID}
      tabIndex={-1}
      className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center"
    >
      <h1 className="font-serif text-4xl font-semibold text-balance sm:text-5xl">{SITE.name}</h1>
      <p className="text-lg">{SITE.tagline}</p>
    </main>
  );
}
