import { districtAt } from "@/config/districts";
import { SEAT_TEXT } from "@/config/usables";
import {
  useActivityStore,
  type ActiveUse,
  type ActivityState,
  type CompletedUse,
} from "@/store/activity";

import type { PlayerSim } from "../character/playerSim";
import { seatOf, stationOf, type SquareLife } from "./squareLife";

/** The id of what the character is using (a seat taken, an apparatus followed, a station), or null. */
function activeId(sim: PlayerSim): string | null {
  const { activity } = sim;
  if (activity.kind === "seated") return activity.seatId;
  if (activity.kind === "using") return activity.apparatusId;
  if (activity.kind === "exercising") return activity.stationId;
  return null;
}

/** What the character is using (a seat, an apparatus, a station of the gym), with the words about it. */
export function describeActivity(sim: PlayerSim, life: SquareLife): ActiveUse | null {
  const { activity } = sim;
  if (activity.kind === "seated") {
    const seat = seatOf(life, activity.seatId);
    if (!seat) return null;
    const text = SEAT_TEXT[seat.kind];
    return { id: seat.id, label: text.label, startText: text.started };
  }
  if (activity.kind === "exercising") {
    const station = stationOf(life, activity.stationId);
    if (!station) return null;
    return { id: station.id, label: station.label, startText: station.startText };
  }
  if (activity.kind === "using") {
    const apparatus = life.apparatus.get(activity.apparatusId)?.apparatus;
    if (!apparatus) return null;
    return { id: apparatus.id, label: apparatus.label, startText: apparatus.text.started };
  }
  return null;
}

/** The last route that ran to its end, with the words said when it is over. */
export function describeCompleted(life: SquareLife): CompletedUse | null {
  const { completed } = life;
  const apparatus = completed ? life.apparatus.get(completed.apparatusId)?.apparatus : undefined;
  if (!completed || !apparatus) return null;
  return { id: apparatus.id, doneText: apparatus.text.done, count: completed.count };
}

/**
 * Tells the bar what the character does (docs/adr/0019, 12C): the district it stands in, the thing
 * it uses and the route it just finished. Called every frame, but nothing is built and the store is
 * not written unless one of them has changed, so nothing re-renders while the character walks about.
 */
export function publishActivityState(sim: PlayerSim, life: SquareLife): void {
  const store = useActivityStore.getState();
  const districtId = districtAt(sim.follower)?.id ?? null;
  const districtChanged = store.districtId !== districtId;
  const activeChanged = (store.active?.id ?? null) !== activeId(sim);
  const completedChanged = store.completed?.count !== life.completed?.count;
  if (!districtChanged && !activeChanged && !completedChanged) return;
  const changes: Partial<Pick<ActivityState, "districtId" | "active" | "completed">> = {};
  if (districtChanged) changes.districtId = districtId;
  if (activeChanged) changes.active = describeActivity(sim, life);
  if (completedChanged) changes.completed = describeCompleted(life);
  // One write: a route that ends clears `active` and sets `completed` in the same frame, and the
  // status must hear both at once ("Kaydıraktan kayıldı.", not "Kalkıldı.").
  useActivityStore.setState(changes);
}
