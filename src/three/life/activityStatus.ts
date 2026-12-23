import { districtAt } from "@/config/districts";
import { BALLOON_GAME, BALLOON_TEXT } from "@/config/lunapark/balloonRules";
import { RIDE_LABELS } from "@/config/lunapark/names";
import {
  RIDE_BUTTON_TEXT,
  RIDE_TEXT,
  ALL_USABLES,
  SEAT_TEXT,
  STATION_STILL_NOTE,
  VEHICLE_TEXT,
} from "@/config/usables";
import {
  useActivityStore,
  type ActiveUse,
  type ActivityState,
  type CompletedUse,
} from "@/store/activity";

import type { PlayerSim } from "../character/playerSim";
import type { DrivingActivity } from "./driving";
import { seatOf, stationOf, type SquareLife } from "./squareLife";

type RidingActivity = Extract<PlayerSim["activity"], { kind: "riding" }>;

/**
 * What is said when the rider has boarded (under reduced motion with the note that the ride stands
 * still), or, when the motion setting changed since, that the ride stopped or runs again.
 */
function rideStartText(activity: RidingActivity): string {
  if (activity.motionChanges > 0) {
    return activity.still ? RIDE_BUTTON_TEXT.motionOn : RIDE_BUTTON_TEXT.motionOff;
  }
  const { climbing, started } = RIDE_TEXT[activity.rideId];
  if (activity.phase === "climbing" && climbing) return climbing;
  return activity.still ? `${started} ${RIDE_BUTTON_TEXT.stillNote}` : started;
}

/**
 * The id of the ride the rider is on: the ride (or its stairs, or its stopping), and, after the motion setting was
 * changed, the number of changes, so each one is a new announcement.
 */
function rideActivityId(activity: RidingActivity): string {
  const { phase, rideId } = activity;
  const base = phase === "stopping" || phase === "climbing" ? `${rideId}:${phase}` : rideId;
  return activity.motionChanges > 0 ? `${base}:motion${activity.motionChanges}` : base;
}

/**
 * The id of the ride, and what is said when it takes this id: the way back and a ride that goes on
 * after it was broken off are told apart from the ride itself (each is said once, as it begins).
 */
function rideOf(activity: DrivingActivity): { id: string; text: string } {
  const text = VEHICLE_TEXT[activity.vehicleId];
  if (activity.phase === "returning") {
    return { id: `${activity.vehicleId}:returning`, text: text.returning };
  }
  if (activity.resumed) {
    return { id: `${activity.vehicleId}:resumed`, text: text.resumed };
  }
  return { id: activity.vehicleId, text: text.boarded };
}

/**
 * Is the character on a ride, as the visitor is told? Waiting at the entrance is not yet riding, and
 * once it walks down the stairs it is over (said once, and the button goes, as at a gym station).
 */
function isOnRide(activity: PlayerSim["activity"]): activity is RidingActivity {
  return activity.kind === "riding" && activity.phase !== "waiting" && activity.phase !== "leaving";
}

/** The id of what the character is using (a seat taken, an apparatus followed, a station), or null. */
function activeId(sim: PlayerSim): string | null {
  const { activity } = sim;
  if (activity.kind === "seated") return activity.seatId;
  if (activity.kind === "using") return activity.apparatusId;
  // Getting off a station again: it is over (said once, and "Kalk" goes).
  if (activity.kind === "exercising") {
    return activity.phase === "leaving" ? null : activity.stationId;
  }
  if (activity.kind === "driving") return rideOf(activity).id;
  if (activity.kind === "playing") return activity.gameId;
  return isOnRide(activity) ? rideActivityId(activity) : null;
}

/** The language mark of a thing's name, from its entry in the "Aletler" list (only English names have one). */
function labelLangOf(id: string): Pick<ActiveUse, "labelLang"> {
  const labelLang = ALL_USABLES.find((usable) => usable.id === id)?.labelLang;
  return labelLang ? { labelLang } : {};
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
    if (!station || activity.phase === "leaving") return null;
    const { id, label, startText } = station;
    return {
      id,
      label,
      ...labelLangOf(id),
      startText: activity.still ? `${startText} ${STATION_STILL_NOTE}` : startText,
    };
  }
  if (activity.kind === "driving") {
    const ride = rideOf(activity);
    const text = VEHICLE_TEXT[activity.vehicleId];
    // On the way back the button shows that the vehicle is heading home, and that a press ends it now.
    const leave =
      activity.phase === "returning"
        ? { text: text.leaveNow, label: text.leaveNowLabel }
        : { text: text.leave, label: text.leaveLabel };
    return {
      id: ride.id,
      label: text.label,
      startText: ride.text,
      endText: text.left,
      leave,
      // Out at sea the "Aletler" button goes (no district), and hands the focus over by itself.
      focusLeave: activity.vehicleId !== "boat",
    };
  }
  if (isOnRide(activity)) {
    const stopping = activity.phase === "stopping";
    // While the ride is stopped the button shows that a second press gets off at once.
    const leave = stopping
      ? { text: RIDE_BUTTON_TEXT.leaveNow, label: RIDE_BUTTON_TEXT.leaveNowLabel }
      : { text: RIDE_BUTTON_TEXT.leave, label: RIDE_BUTTON_TEXT.leaveLabel };
    return {
      id: rideActivityId(activity),
      label: RIDE_LABELS[activity.rideId],
      startText: stopping ? RIDE_TEXT[activity.rideId].stopping : rideStartText(activity),
      endText: RIDE_TEXT[activity.rideId].left,
      leave,
      focusLeave: true,
    };
  }
  if (activity.kind === "playing") {
    return {
      id: activity.gameId,
      label: BALLOON_GAME.label,
      startText: BALLOON_TEXT.started,
      endText: BALLOON_TEXT.left,
      leave: { text: BALLOON_TEXT.leave, label: BALLOON_TEXT.leaveLabel },
    };
  }
  if (activity.kind === "using") {
    const apparatus = life.apparatus.get(activity.apparatusId)?.apparatus;
    if (!apparatus) return null;
    const { id, label, text } = apparatus;
    return { id, label, ...labelLangOf(id), startText: text.started };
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
    sim.activity.kind === "driving" && sim.activity.vehicleId === "boat"
      ? null
      : (districtAt(sim.follower)?.id ?? null);
  const districtChanged = store.districtId !== districtId;
  const activeChanged = (store.active?.id ?? null) !== activeId(sim);
  const completedChanged = store.completed?.count !== life.completed?.count;
  const noticeChanged = store.notice?.count !== life.notice?.count;
  if (!districtChanged && !activeChanged && !completedChanged && !noticeChanged) return;
  const changes: Partial<Pick<ActivityState, "districtId" | "active" | "completed" | "notice">> =
    {};
  if (districtChanged) changes.districtId = districtId;
  if (activeChanged) changes.active = describeActivity(sim, life);
  if (completedChanged) changes.completed = describeCompleted(life);
  if (noticeChanged) changes.notice = life.notice;
  // One write: a route that ends clears `active` and sets `completed` in the same frame, and the
  // status must hear both at once ("Kaydıraktan kayıldı.", not "Kalkıldı.").
  useActivityStore.setState(changes);
}
