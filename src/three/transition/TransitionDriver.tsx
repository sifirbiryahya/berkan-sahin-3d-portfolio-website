import { useFrame } from "@react-three/fiber";

import { FRAME_PRIORITY } from "@/config/scene";
import { useNavigationStore } from "@/store/navigation";
import { dollyAt } from "@/store/sequence";

import { getProbe } from "../core/probe";
import { writeTransition, type TransitionState } from "./state";

/**
 * Each frame, before the camera: how far has the dolly got? It is a pure function of the machine's
 * sequence and the wall clock (the same one the warm light on the page reads), so the camera and
 * the light stay together even when frames are late.
 */
export function TransitionDriver({ state }: { state: TransitionState }) {
  useFrame(() => {
    const { sequence, targetHouseId } = useNavigationStore.getState();
    const dolly = dollyAt(sequence, performance.now());
    writeTransition(state, dolly, dolly > 0 ? targetHouseId : null);
    getProbe().dolly = dolly;
  }, FRAME_PRIORITY.transition);

  return null;
}
