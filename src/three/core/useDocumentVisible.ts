import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

const getSnapshot = (): boolean => document.visibilityState === "visible";
/** Never used by the client-only scene, but required by the API. */
const getServerSnapshot = (): boolean => true;

/** False while the tab is hidden: the scene pauses rendering then. */
export function useDocumentVisible(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
