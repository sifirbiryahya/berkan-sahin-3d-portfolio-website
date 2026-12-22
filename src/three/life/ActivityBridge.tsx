import { useEffect } from "react";

import { ALL_USABLES } from "@/config/usables";
import { prefersReducedMotion } from "@/lib/reducedMotion";
import { useActivityStore, type ActivityRequest } from "@/store/activity";
import { useInteractionStore } from "@/store/interaction";
import { canWalk, useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import type { PlayerSim } from "../character/playerSim";
import { getWorldGrid } from "../navigation/worldGrid";
import { isExercisingAt, leaveStation, standUp, visit, type SquareLife } from "./squareLife";

export interface ActivityBridgeProps {
  sim: PlayerSim;
  life: SquareLife;
  /** The square is on the screen (a room has its own controls). */
  active: boolean;
}

/**
 * Carries out the requests of the "Aletler" menu and the "Kalk" button (docs/adr/0019, 12C): "use
 * this" walks the character to the thing exactly as a click on it would (an ordinary walk for the
 * navigation machine; the use starts on arrival), "stand up" ends what it is doing. A request is
 * refused while the character cannot walk (a door transition, the exit from a house, a dialog) or is
 * out of sight. Renders nothing.
 */
export function ActivityBridge({ sim, life, active }: ActivityBridgeProps) {
  useEffect(() => {
    if (!active) return undefined;
    const carryOut = (request: ActivityRequest) => {
      // Read when it is carried out: a request may have waited for the character to get off a station.
      const reducedMotion = prefersReducedMotion();
      if (useSceneStore.getState().paused || sim.hidden) return;
      const navigation = useNavigationStore.getState();
      if (!canWalk(navigation.phase)) return;
      if (request.kind === "stand") {
        standUp(sim, life, reducedMotion);
        return;
      }
      const usable = ALL_USABLES.find((candidate) => candidate.id === request.usableId);
      if (!usable) return;
      // From one station to another: off the first one properly, then on.
      if (
        !isExercisingAt(sim, usable.target) &&
        leaveStation(sim, reducedMotion, () => carryOut(request))
      ) {
        return;
      }
      if (visit(sim, life, usable.target, getWorldGrid(), reducedMotion)) {
        useInteractionStore.getState().dismissHint();
        navigation.dispatch({ type: "CLICK_GROUND" });
      }
    };
    return useActivityStore.subscribe((state, previous) => {
      const { request } = state;
      if (request !== null && request !== previous.request) carryOut(request);
    });
  }, [active, sim, life]);

  return null;
}
