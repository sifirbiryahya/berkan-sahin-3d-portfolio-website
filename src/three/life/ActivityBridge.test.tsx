import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { SPAWN_POINT } from "@/config/world";
import { useActivityStore } from "@/store/activity";
import { useInteractionStore } from "@/store/interaction";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { createPlayerSim } from "../character/playerSim";
import { ActivityBridge } from "./ActivityBridge";
import { createSquareLife, stepActivity } from "./squareLife";

function resetStores() {
  useActivityStore.getState().reset();
  useNavigationStore.getState().reset();
  useInteractionStore.getState().reset();
  useSceneStore.getState().reset();
}

beforeEach(resetStores);
afterEach(resetStores);

function mount(active = true) {
  const sim = createPlayerSim(SPAWN_POINT, CHARACTER.spawnYawDeg);
  const life = createSquareLife();
  render(<ActivityBridge sim={sim} life={life} active={active} />);
  return { sim, life };
}

describe("ActivityBridge (docs/adr/0019, 12C)", () => {
  it("walks the character to the chosen thing like a click on it", () => {
    const { sim } = mount();
    act(() => useActivityStore.getState().requestUse("slide"));
    expect(sim.activity).toMatchObject({
      kind: "heading",
      target: { kind: "apparatus", apparatusId: "slide" },
    });
    expect(useNavigationStore.getState().phase).toBe("moving");
    expect(useInteractionStore.getState().hintDismissed).toBe(true);
  });

  it("does nothing while the character cannot walk, or for a thing that is not there", () => {
    const { sim } = mount();
    act(() => useActivityStore.getState().requestUse("no-such-thing"));
    expect(sim.activity.kind).toBe("none");
    // A door transition is under way: nothing may walk.
    act(() => useNavigationStore.setState({ phase: "entering" }));
    const phase = useNavigationStore.getState().phase;
    act(() => useActivityStore.getState().requestUse("slide"));
    expect(sim.activity.kind).toBe("none");
    expect(useNavigationStore.getState().phase).toBe(phase);
  });

  it("does nothing while the square is not the one on the screen", () => {
    const { sim } = mount(false);
    act(() => useActivityStore.getState().requestUse("slide"));
    expect(sim.activity.kind).toBe("none");
  });

  it("stands the character up from where it sits", () => {
    const { sim, life } = mount();
    act(() => useActivityStore.getState().requestUse("seesaw"));
    // Placed on arrival is the reduced-motion path; here the walk is skipped by the test.
    sim.follower.moving = false;
    const seat = life.seats.find((candidate) => candidate.id === "seesaw:1");
    if (!seat) throw new Error("no seesaw seat");
    sim.follower.x = seat.approach.x;
    sim.follower.z = seat.approach.z;
    stepActivity(sim, life, 1 / 30, false);
    expect(sim.activity.kind).toBe("seated");
    act(() => useActivityStore.getState().requestStand());
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
  });
});
