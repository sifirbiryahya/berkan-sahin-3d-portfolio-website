import { districtAt } from "@/config/districts";
import { PIER_BOAT } from "@/config/pier/names";
import { SEAT_TEXT, VEHICLE_TEXT } from "@/config/usables";
import {
  useActivityStore,
  type ActiveUse,
  type ActivityState,
  type CompletedUse,
} from "@/store/activity";

import type { PlayerSim } from "../character/playerSim";
import { seatOf, stationOf, type SquareLife } from "./squareLife";

type DrivingActivity = Extract<PlayerSim["activity"], { kind: "driving" }>;

/**
 * The id of the ride, and what is said when it takes this id: the way back and a ride that goes on
 * after it was broken off are told apart from the ride itself (each is said once, as it begins).
 */
function rideOf(activity: DrivingActivity): { id: string; text: string } {
  if (activity.phase === "returning") {
    return { id: `${activity.vehicleId}:returning`, text: VEHICLE_TEXT.returning };
  }
  if (activity.resumed) {
    return { id: `${activity.vehicleId}:resumed`, text: VEHICLE_TEXT.resumed };
  }
  return { id: activity.vehicleId, text: VEHICLE_TEXT.boarded };
}

/** The id of what the character is using (a seat taken, an apparatus followed, a station), or null. */
function activeId(sim: PlayerSim): string | null {
  const { activity } = sim;
  if (activity.kind === "seated") return activity.seatId;
  if (activity.kind === "using") return activity.apparatusId;
  if (activity.kind === "exercising") return activity.stationId;
  if (activity.kind === "driving") return rideOf(activity).id;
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
  if (activity.kind === "driving") {
    const ride = rideOf(activity);
    // On the way back the button shows that the boat is heading home, and that a press ends it now.
    const leave =
      activity.phase === "returning"
        ? { text: VEHICLE_TEXT.leaveNow, label: VEHICLE_TEXT.leaveNowLabel }
        : { text: VEHICLE_TEXT.leave, label: VEHICLE_TEXT.leaveLabel };
    return {
      id: ride.id,
      label: PIER_BOAT.label,
      startText: ride.text,
      endText: VEHICLE_TEXT.left,
      leave,
    };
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
  // While driving the boat the district is none: the mooring lies outside the pier's bounds, and the
  // bar's "Aletler" must neither go nor come back as the boat drifts over the line.
  const districtId =
    sim.activity.kind === "driving" ? null : (districtAt(sim.follower)?.id ?? null);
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
