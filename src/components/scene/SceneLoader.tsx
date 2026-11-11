"use client";

import dynamic from "next/dynamic";

import type { SceneView } from "@/config/scene";
import { useSceneStore } from "@/store/scene";

import { currentSimpleReason } from "./simpleDecision";

/**
 * The only bridge between the DOM layer and the 3D layer (docs/adr/0002, ADR-0004). The import is
 * lazy and client-only: the 3D chunk (three, react-three-fiber, drei) is requested the first time
 * this component renders, which SceneHost does only after the visitor has been on "/".
 */
const SceneRoot = dynamic(() => import("@/three/SceneRoot").then((module) => module.SceneRoot), {
  ssr: false,
  loading: () => null,
});

export interface SceneLoaderProps {
  /** What the canvas shows: the square, a walkable room, or nothing (paused). */
  view: SceneView;
}

export function SceneLoader({ view }: SceneLoaderProps) {
  return <SceneRoot view={view} />;
}

/**
 * Starts downloading the 3D chunk without rendering anything. It is called the moment a visitor
 * on an interior page asks to go back to the square, so the download overlaps the light covering
 * the page (docs/adr/0010). It is deliberately not called earlier (not on load, not on hover, not
 * when idle): an interior page never downloads the scene for a visitor who does not go back.
 * Nothing happens when the scene has been requested already, the browser has no WebGL2 or simple
 * mode is on (chosen or started by itself): that mode never downloads the scene (docs/adr/0012).
 */
export function preloadScene(): void {
  if (useSceneStore.getState().hasEnteredSquare || currentSimpleReason() !== null) return;
  // The same module specifier as above: the bundler gives both calls the same chunk.
  // A failed download is reported by the scene loading itself (SceneHost); this early request
  // must not add an unhandled rejection to the console.
  import("@/three/SceneRoot").catch(() => undefined);
}
