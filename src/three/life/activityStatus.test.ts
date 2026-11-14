import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CHARACTER } from "@/config/character";
import { PARK_APPARATUS } from "@/config/park";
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
