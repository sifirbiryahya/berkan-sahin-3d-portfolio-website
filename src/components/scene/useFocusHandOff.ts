import { useEffect, useRef, type RefObject } from "react";

/**
 * Hands the keyboard focus on when a control goes away while it has it (the "Kalk" button when the
 * character stands up, "Aletler" when the character leaves the park), so it never falls to the
 * page (docs/adr/0019, 12C). Whether the focus is inside `container` is followed with `focusin` on
 * the document: an element that is removed loses the focus without a dependable `blur`. When
 * `present` turns false while it was there, `fallback()` gets the focus.
 */
export function useFocusHandOff(
  present: boolean,
  container: RefObject<HTMLElement | null>,
  fallback: () => HTMLElement | null,
): void {
  const inside = useRef(false);
  const wasPresent = useRef(present);
  const fallbackRef = useRef(fallback);

  useEffect(() => {
    fallbackRef.current = fallback;
  }, [fallback]);

  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      inside.current =
        event.target instanceof Node && (container.current?.contains(event.target) ?? false);
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, [container]);

  useEffect(() => {
    const was = wasPresent.current;
    wasPresent.current = present;
    if (present || !was || !inside.current) return;
    inside.current = false;
    fallbackRef.current()?.focus({ preventScroll: true });
  }, [present]);
}
