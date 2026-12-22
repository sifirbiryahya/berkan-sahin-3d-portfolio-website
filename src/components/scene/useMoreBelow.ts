import { useEffect, useState, type RefObject } from "react";

/** Less than this left to scroll (CSS pixels) counts as the end: browsers round scroll positions. */
const END_SLACK_PX = 4;

/**
 * Is there more of a scrolling panel below what it shows? Read when it opens, scrolls or changes
 * size, so a hint can say that the list goes on (phones hide the scroll bar).
 */
export function useMoreBelow(panel: RefObject<HTMLElement | null>, shown: boolean): boolean {
  const [more, setMore] = useState(false);

  useEffect(() => {
    const element = panel.current;
    if (!shown || !element) return undefined;
    const update = () =>
      setMore(element.scrollHeight - element.clientHeight - element.scrollTop > END_SLACK_PX);
    const controller = new AbortController();
    element.addEventListener("scroll", update, { passive: true, signal: controller.signal });
    // The first call comes right after it starts to observe: the panel has just been laid out.
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    observer?.observe(element);
    return () => {
      controller.abort();
      observer?.disconnect();
    };
  }, [panel, shown]);

  return shown && more;
}
