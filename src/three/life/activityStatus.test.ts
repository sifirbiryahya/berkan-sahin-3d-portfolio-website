import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CHARACTER } from "@/config/character";
import { PARK_APPARATUS } from "@/config/park";
import { BOAT_DOCK, PIER_BOAT } from "@/config/pier/boat";
import { BALLOON_GAME, BALLOON_TEXT } from "@/config/lunapark/balloonRules";
import { BUMPER_VEHICLE } from "@/config/lunapark/bumper";
import { BUMPER } from "@/config/lunapark/names";
import { RIDES } from "@/config/lunapark/rides";
import { RIDE_BUTTON_TEXT, RIDE_TEXT, STATION_STILL_NOTE, VEHICLE_TEXT } from "@/config/usables";
import { SPAWN_POINT } from "@/config/world";
import { useActivityStore } from "@/store/activity";

import { createPlayerSim, placePlayer } from "../character/playerSim";
import { getWorldGrid } from "../navigation/worldGrid";
import { describeActivity, describeCompleted, publishActivityState } from "./activityStatus";
import { createSquareLife, stepActivity, visit } from "./squareLife";

const DT = 1 / 30;

beforeEach(() => useActivityStore.getState().reset());
afterEach(() => useActivityStore.getState().reset());

function freshPark() {
  const sim = createPlayerSim(SPAWN_POINT, CHARACTER.spawnYawDeg);
  const life = createSquareLife();
  return { sim, life };
}

/** Walks the character to a target (reduced motion: placed) and lets it arrive. */
function goTo(target: Parameters<typeof visit>[2]) {
  const { sim, life } = freshPark();
  visit(sim, life, target, getWorldGrid(), true);
  stepActivity(sim, life, DT, true);
  return { sim, life };
}

describe("what the character is using (docs/adr/0019, 12C)", () => {
  it("names a seat by its kind and an apparatus by its own name", () => {
    const seesaw = goTo({ kind: "seat", seatId: "seesaw:1" });
    expect(describeActivity(seesaw.sim, seesaw.life)).toEqual({
      id: "seesaw:1",
      label: "Tahterevalli",
      startText: "Tahterevalliye binildi.",
    });
    const idle = freshPark();
    expect(describeActivity(idle.sim, idle.life)).toBeNull();

    const slide = freshPark();
    visit(
      slide.sim,
      slide.life,
      { kind: "apparatus", apparatusId: "slide" },
      getWorldGrid(),
      false,
    );
    // Not reduced: walk it there by placing it at the start, then step into the route.
    const start = PARK_APPARATUS.find((item) => item.id === "slide")?.approach ?? SPAWN_POINT;
    placePlayer(slide.sim, { x: start.x, z: start.z }, 0);
    slide.sim.activity = {
      kind: "using",
      apparatusId: "slide",
      posture: "stand",
      version: { moves: slide.sim.moveVersion, places: slide.sim.placeVersion },
      elapsedS: 0,
      exit: { x: start.x, z: start.z, yaw: 0 },
    };
    expect(describeActivity(slide.sim, slide.life)).toMatchObject({
      id: "slide",
      label: "Kaydırak",
    });
  });

  it("reports a finished route with its closing words", () => {
    const { sim, life } = goTo({ kind: "apparatus", apparatusId: "monkey-bars" });
    expect(sim.activity.kind).toBe("none");
    expect(describeCompleted(life)).toEqual({
      id: "monkey-bars",
      doneText: "Monkey bardan geçildi.",
      count: 1,
    });
  });

  it("writes to the store only when something changed", () => {
    const { sim, life } = goTo({ kind: "seat", seatId: "seesaw:1" });
    publishActivityState(sim, life);
    const first = useActivityStore.getState();
    expect(first.districtId).toBe("park");
    expect(first.active?.id).toBe("seesaw:1");
    const listener = vi.fn();
    const stop = useActivityStore.subscribe(listener);
    publishActivityState(sim, life);
    publishActivityState(sim, life);
    expect(listener).not.toHaveBeenCalled();
    sim.activity = { kind: "none" };
    publishActivityState(sim, life);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(useActivityStore.getState().active).toBeNull();
    stop();
  });

  it("tells the end of a route in one write (active cleared and completed set together)", () => {
    const { sim, life } = freshPark();
    useActivityStore.setState({
      districtId: "park",
      active: { id: "slide", label: "Kaydırak", startText: "" },
    });
    life.completed = { apparatusId: "slide", count: 1 };
    placePlayer(sim, { x: -103, z: 80 }, 0);
    const listener = vi.fn();
    const stop = useActivityStore.subscribe(listener);
    publishActivityState(sim, life);
    expect(listener).toHaveBeenCalledTimes(1);
    const state = useActivityStore.getState();
    expect(state.active).toBeNull();
    expect(state.completed).toMatchObject({ id: "slide", count: 1 });
    stop();
  });
});

describe("what the character is exercising on (docs/adr/0019, 12D)", () => {
  it.each([
    ["pull-up", "Barfiks", "Barfikse asılındı."],
    ["bench-press", "Bench press", "Bench press sehpasına yatıldı."],
    ["sit-up", "Mekik", "Mekik sehpasına yatıldı."],
    // The real gym (stage 16E).
    ["squat", "Squat", "Squat rafına geçildi."],
    ["shoulder-press", "Omuz press", "Omuz press için sehpaya oturuldu."],
    ["lateral-raise", "Yana açış", "Dambıllar alındı: yana açış."],
    ["dumbbell-curl", "Dambıl curl", "Dambıllar alındı: curl."],
    ["ez-curl", "EZ bar curl", "EZ bar alındı."],
    ["pec-deck", "Pec deck", "Pec deck makinesine oturuldu."],
    ["lat-pulldown", "Lat pulldown", "Lat pulldown makinesine oturuldu."],
    ["seated-row", "Oturarak çekiş", "Oturarak çekiş makinesine oturuldu."],
    ["leg-press", "Leg press", "Leg press makinesine oturuldu."],
    ["leg-extension", "Bacak uzatma", "Bacak uzatma makinesine oturuldu."],
    ["leg-curl", "Bacak bükme", "Bacak bükme makinesine oturuldu."],
    ["treadmill", "Koşu bandı", "Koşu bandına çıkıldı."],
    ["bike", "Kondisyon bisikleti", "Bisiklete binildi."],
  ] as const)("names the %s station and says what is said when it is taken", (id, label, text) => {
    const { sim, life } = goTo({ kind: "station", stationId: id });
    // English names carry their language (WCAG 3.1.2).
    const english = ["bench-press", "squat", "pec-deck", "lat-pulldown", "leg-press"].includes(id);
    const name = { id, label, ...(english ? { labelLang: "en" } : {}) };
    if (sim.activity.kind !== "exercising") throw new Error("not exercising");
    // Taken under reduced motion: that nothing is repeated is said too.
    expect(describeActivity(sim, life)).toStrictEqual({
      ...name,
      startText: `${text} ${STATION_STILL_NOTE}`,
    });
    sim.activity.still = false;
    expect(describeActivity(sim, life)).toStrictEqual({ ...name, startText: text });
  });

  it("tells the bar the district and the station once, in the gym", () => {
    const { sim, life } = goTo({ kind: "station", stationId: "pull-up" });
    publishActivityState(sim, life);
    const state = useActivityStore.getState();
    expect(state.districtId).toBe("gym");
    expect(state.active?.id).toBe("pull-up");
  });

  it("names a bench on the sand like any bench", () => {
    const { sim, life } = goTo({ kind: "seat", seatId: "gym-bench:north" });
    expect(describeActivity(sim, life)).toEqual({
      id: "gym-bench:north",
      label: "Bank",
      startText: "Banka oturuldu.",
    });
  });
});

describe("what the character is driving (stage 12E)", () => {
  function onTheBoat() {
    const { sim, life } = freshPark();
    placePlayer(sim, BOAT_DOCK.boarding, 0);
    visit(sim, life, { kind: "vehicle", vehicleId: PIER_BOAT.id }, getWorldGrid(), true);
    stepActivity(sim, life, DT, true);
    if (sim.activity.kind !== "driving") throw new Error("not driving");
    return { sim, life, activity: sim.activity };
  }

  it("names the ride, its way back and the ride taken up again by their own id and words", () => {
    const { sim, life, activity } = onTheBoat();
    expect(describeActivity(sim, life)).toMatchObject({
      id: PIER_BOAT.id,
      label: PIER_BOAT.label,
      startText: VEHICLE_TEXT.boat.boarded,
      endText: VEHICLE_TEXT.boat.left,
      leave: { text: VEHICLE_TEXT.boat.leave },
    });
    activity.phase = "returning";
    expect(describeActivity(sim, life)).toMatchObject({
      id: `${PIER_BOAT.id}:returning`,
      startText: VEHICLE_TEXT.boat.returning,
      // On the way back the button shows it, and a press there ends the ride at once.
      leave: { text: VEHICLE_TEXT.boat.leaveNow, label: VEHICLE_TEXT.boat.leaveNowLabel },
    });
    activity.phase = "driving";
    activity.resumed = true;
    expect(describeActivity(sim, life)).toMatchObject({
      id: `${PIER_BOAT.id}:resumed`,
      startText: VEHICLE_TEXT.boat.resumed,
      leave: { text: VEHICLE_TEXT.boat.leave },
    });
  });

  it('publishes no district while driving, so "Aletler" does not come and go as the boat drifts', () => {
    const { sim, life } = onTheBoat();
    useActivityStore.setState({ districtId: "pier" });
    publishActivityState(sim, life);
    expect(useActivityStore.getState().districtId).toBeNull();
    expect(useActivityStore.getState().active?.id).toBe(PIER_BOAT.id);
    // Over the pier's bounds or out at sea: still none.
    sim.follower.x = BOAT_DOCK.boarding.x;
    sim.follower.z = BOAT_DOCK.boarding.z;
    publishActivityState(sim, life);
    expect(useActivityStore.getState().districtId).toBeNull();
    // Off the boat the district comes back with the end of the ride, in the same write.
    placePlayer(sim, BOAT_DOCK.boarding, 0);
    sim.activity = { kind: "none" };
    publishActivityState(sim, life);
    expect(useActivityStore.getState().districtId).toBe("pier");
    expect(useActivityStore.getState().active).toBeNull();
  });
});

describe("what the character is riding (stage 12F)", () => {
  it("tells the stairs from the ride, and is over once the rider walks down them (stage 18)", () => {
    const { sim, life, activity } = onTheWheel();
    activity.rideId = "ship";
    activity.still = false;
    activity.phase = "waiting";
    expect(describeActivity(sim, life)).toBeNull();
    activity.phase = "climbing";
    expect(describeActivity(sim, life)).toMatchObject({
      id: "ship:climbing",
      startText: RIDE_TEXT.ship.climbing,
    });
    activity.phase = "running";
    expect(describeActivity(sim, life)).toMatchObject({
      id: "ship",
      startText: RIDE_TEXT.ship.started,
    });
    activity.phase = "stopping";
    expect(describeActivity(sim, life)).toMatchObject({
      id: "ship:stopping",
      startText: RIDE_TEXT.ship.stopping,
      leave: { text: RIDE_BUTTON_TEXT.leaveNow },
    });
    activity.phase = "leaving";
    expect(describeActivity(sim, life)).toBeNull();
    publishActivityState(sim, life);
    expect(useActivityStore.getState().active).toBeNull();
  });

  function onTheWheel() {
    const { sim, life } = freshPark();
    placePlayer(sim, RIDES.wheel.boarding, 0);
    visit(sim, life, { kind: "ride", rideId: "wheel" }, getWorldGrid(), true);
    stepActivity(sim, life, DT, true);
    if (sim.activity.kind !== "riding") throw new Error("not riding");
    return { sim, life, activity: sim.activity };
  }

  it("says that the ride stands still when it was boarded under reduced motion", () => {
    const { sim, life } = onTheWheel();
    expect(describeActivity(sim, life)).toMatchObject({
      id: "wheel",
      startText: `${RIDE_TEXT.wheel.started} ${RIDE_BUTTON_TEXT.stillNote}`,
    });
  });

  it("gives each change of the motion setting its own id and words", () => {
    const { sim, life, activity } = onTheWheel();
    // Reduced motion turned off while riding.
    activity.still = false;
    activity.motionChanges = 1;
    expect(describeActivity(sim, life)).toMatchObject({
      id: "wheel:motion1",
      startText: RIDE_BUTTON_TEXT.motionOff,
    });
    // ...and on again.
    activity.still = true;
    activity.motionChanges = 2;
    expect(describeActivity(sim, life)).toMatchObject({
      id: "wheel:motion2",
      startText: RIDE_BUTTON_TEXT.motionOn,
    });
  });

  it("publishes the change to the store, so the status says it", () => {
    const { sim, life, activity } = onTheWheel();
    publishActivityState(sim, life);
    expect(useActivityStore.getState().active?.id).toBe("wheel");
    activity.still = false;
    activity.motionChanges = 1;
    publishActivityState(sim, life);
    expect(useActivityStore.getState().active).toMatchObject({
      id: "wheel:motion1",
      startText: "Hareketi azalt kapandı: alet yeniden çalışıyor.",
    });
  });
});

describe("the bumper car and the balloon stall (stage 18)", () => {
  it("names the bumper car, and moves the focus to its button", () => {
    const { sim, life } = freshPark();
    placePlayer(sim, BUMPER_VEHICLE.dock.boarding, 0);
    visit(sim, life, { kind: "vehicle", vehicleId: BUMPER.id }, getWorldGrid(), true);
    stepActivity(sim, life, DT, true);
    expect(describeActivity(sim, life)).toMatchObject({
      id: BUMPER.id,
      startText: VEHICLE_TEXT.bumper.boarded,
      focusLeave: true,
    });
  });

  it("names the balloon game with its own way out", () => {
    const { sim, life } = goTo({ kind: "game", gameId: BALLOON_GAME.id });
    expect(describeActivity(sim, life)).toEqual({
      id: BALLOON_GAME.id,
      label: BALLOON_GAME.label,
      startText: BALLOON_TEXT.started,
      endText: BALLOON_TEXT.left,
      leave: { text: BALLOON_TEXT.leave, label: BALLOON_TEXT.leaveLabel },
    });
  });
});
