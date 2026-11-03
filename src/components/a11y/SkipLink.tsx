import { MAIN_CONTENT_ID } from "@/config/site";

/** First focusable element on every page: lets keyboard users jump past navigation. */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="sr-only rounded-md bg-secondary px-4 py-2 font-semibold text-background focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-(--z-skip-link) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
    >
      İçeriğe geç
    </a>
  );
}
