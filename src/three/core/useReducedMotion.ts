/**
 * Should the scene move less? Every 3D consumer (camera rig, markers, character, sea, clouds,
 * boats, doors, post-processing) reads this one hook, so the operating system's request and the
 * visitor's "Hareketi azalt" setting reach all of them together. It is `useMotionPreference`
 * (docs/adr/0012): a React-only hook in `src/lib`, shared with the DOM side. Code that is not a
 * component uses `prefersReducedMotion` from `@/lib/reducedMotion`. Nothing in `src/three` may
 * read the media query on its own.
 */
export { useMotionPreference as useReducedMotion } from "@/lib/useMotionPreference";
