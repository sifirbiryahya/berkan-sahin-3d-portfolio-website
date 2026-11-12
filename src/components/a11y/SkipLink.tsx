import { SKIP_LINKS } from "@/config/settings";
import { MAIN_CONTENT_ID } from "@/config/site";

export const SKIP_LINK_CLASS =
  "sr-only rounded-md bg-secondary px-4 py-2 font-semibold text-on-secondary focus:not-sr-only focus:fixed focus:top-[max(1rem,var(--safe-top))] focus:left-[max(1rem,var(--safe-left))] focus:z-(--z-skip-link) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

/** First focusable element on every page: lets keyboard users jump past navigation. */
export function SkipLink() {
  return (
    // Out of reach (inert) behind a walkable room's dialog, like the menu (docs/adr/0015).
    <a href={`#${MAIN_CONTENT_ID}`} className={SKIP_LINK_CLASS} data-modal-inert>
      {SKIP_LINKS.toContent}
    </a>
  );
}
