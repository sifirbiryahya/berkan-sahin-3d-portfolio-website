"use client";

import { SQUARE_REGION_ID, SQUARE_REGION_TEXT } from "@/config/settings";
import { useSceneStore } from "@/store/scene";

/**
 * The text alternative of the square (the canvas itself is hidden from assistive technology). The
 * server HTML describes the 3D scene; once the square knows there is none (simple mode, no
 * WebGL2, a failed load) the text no longer mentions it.
 */
export function SquareRegion() {
  const withoutScene = useSceneStore(
    (state) => state.simpleReason !== null || state.status === "failed",
  );
  return (
    <section id={SQUARE_REGION_ID} aria-label={SQUARE_REGION_TEXT.label} className="sr-only">
      <p>{withoutScene ? SQUARE_REGION_TEXT.bodySimple : SQUARE_REGION_TEXT.body}</p>
    </section>
  );
}
