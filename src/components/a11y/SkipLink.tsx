import { SKIP_LINKS, SQUARE_MENU_ID } from "@/config/settings";
import { MAIN_CONTENT_ID } from "@/config/site";

const SKIP_LINK_CLASS =
  "sr-only rounded-md bg-secondary px-4 py-2 font-semibold text-on-secondary focus:not-sr-only focus:fixed focus:top-[max(1rem,var(--safe-top))] focus:left-[max(1rem,var(--safe-left))] focus:z-(--z-skip-link) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

/** First focusable element on every page: lets keyboard users jump past navigation. */
export function SkipLink() {
  return (
    <a href={`#${MAIN_CONTENT_ID}`} className={SKIP_LINK_CLASS}>
      {SKIP_LINKS.toContent}
    </a>
  );
}

/**
 * Second skip link, on the square only: the 3D scene is decorative and carries no focusable
 * content, so this jumps straight to the menu (the page links), past the brand panel and the
 * house labels.
 */
export function MenuSkipLink() {
  return (
    <a href={`#${SQUARE_MENU_ID}`} className={SKIP_LINK_CLASS}>
      {SKIP_LINKS.toMenu}
    </a>
  );
}
