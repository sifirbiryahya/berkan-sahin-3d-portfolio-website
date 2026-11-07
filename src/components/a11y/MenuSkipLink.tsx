"use client";

import { SKIP_LINKS, SQUARE_MENU_ID } from "@/config/settings";
import { useSceneStore } from "@/store/scene";

import { SKIP_LINK_CLASS } from "./SkipLink";

/**
 * Second skip link, on the square only: the 3D scene is decorative and carries no focusable
 * content, so this jumps straight to the menu (the page links), past the brand panel and the
 * house labels. Without a 3D scene (simple mode, no WebGL2, a failed load) it does not talk about
 * 3D: there is nothing to skip.
 */
export function MenuSkipLink() {
  const withoutScene = useSceneStore(
    (state) => state.simpleReason !== null || state.status === "failed",
  );
  return (
    <a href={`#${SQUARE_MENU_ID}`} className={SKIP_LINK_CLASS}>
      {withoutScene ? SKIP_LINKS.toMenuSimple : SKIP_LINKS.toMenu}
    </a>
  );
}
