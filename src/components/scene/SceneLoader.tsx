"use client";

import dynamic from "next/dynamic";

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
  active: boolean;
}

export function SceneLoader({ active }: SceneLoaderProps) {
  return <SceneRoot active={active} />;
}
