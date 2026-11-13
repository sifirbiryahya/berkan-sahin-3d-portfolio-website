import type { DistrictId } from "@/config/districts";
import { useInteractionStore } from "@/store/interaction";
import { canWalk, useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

/**
 * "Go to the district" from the menu or a district's label (docs/adr/0019): the character walks
 * into the district, to its arrival point (or is placed there under reduced motion). While the exit
 * from a house is still running the request waits for it to end; during any other transition
 * nothing happens.
 * Returns whether the request was taken.
 */
export function goToDistrict(districtId: DistrictId): boolean {
  if (useSceneStore.getState().status !== "ready") return false;
  const navigation = useNavigationStore.getState();
  if (navigation.phase === "exiting") {
    navigation.dispatch({ type: "QUEUE_REQUEST", request: { kind: "district", districtId } });
  } else if (canWalk(navigation.phase)) {
    navigation.dispatch({ type: "GO_DISTRICT", districtId });
  } else {
    return false;
  }
  useInteractionStore.getState().dismissHint();
  return true;
}
