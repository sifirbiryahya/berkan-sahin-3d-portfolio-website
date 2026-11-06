"use client";

import { SimpleMenu } from "@/components/simple/SimpleMenu";
import { useSceneStore } from "@/store/scene";

import { SquareMenu } from "./SquareMenu";
import { isSimpleModeReason } from "./simpleDecision";

/**
 * The menu of the square: the bar that walks the character while the scene runs (and as the plain
 * links when it failed), the card list while simple mode is on. The server HTML and the first
 * render are always the bar; simple mode takes over as soon as the square has decided.
 */
export function HomeMenu() {
  const simple = useSceneStore((state) => isSimpleModeReason(state.simpleReason));
  return simple ? <SimpleMenu /> : <SquareMenu />;
}
