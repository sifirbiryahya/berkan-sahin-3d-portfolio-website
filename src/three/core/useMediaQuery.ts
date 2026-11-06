import { useCallback, useSyncExternalStore } from "react";

/** The scene is client-only, so the server value is never used. */
const getServerSnapshot = (): boolean => false;

/** Does a media query match right now, and does the component follow it when it changes? */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  const getSnapshot = useCallback(() => window.matchMedia(query).matches, [query]);
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
