import { describe, expect, it } from "vitest";

import { ANIMAL_BEHAVIOUR, ANIMALS, type AnimalSpec } from "@/config/animals";

import type { GroundPoint } from "../navigation/shapes";
import {
  createBrain,
  isResting,
  stepBrain,
  type AnimalBrain,
  type BrainWorld,
} from "./animalBrain";

const DT = 1 / 30;
const LONG_S = 60;

const cat: AnimalSpec = { id: "cat:test", kind: "cat", variant: 0, start: { x: 0, z: 0 }, seed: 7 };
const dog: AnimalSpec = { id: "dog:test", kind: "dog", variant: 0, start: { x: 0, z: 0 }, seed: 9 };

/** An open field: every point can be stood on and every route is a straight line. */
function openWorld(player: GroundPoint | null = null): BrainWorld {
  return {
    player,
    route: (from, to) => [from, to],
    canStand: () => true,
  };
}

function run(brain: AnimalBrain, seconds: number, world: BrainWorld, reduced = false): void {
  for (let t = 0; t < seconds; t += DT) stepBrain(brain, DT, world, reduced);
}

describe("an animal on its own", () => {
  it("starts resting and, in time, wanders off and rests again", () => {
    const brain = createBrain(cat);
    expect(isResting(brain.activity)).toBe(true);
    const seen = new Set<string>();
    for (let t = 0; t < LONG_S; t += DT) {
      stepBrain(brain, DT, openWorld(), false);
      seen.add(brain.activity);
    }
    expect(seen.has("walk")).toBe(true);
    expect([...seen].some((activity) => isResting(activity as AnimalBrain["activity"]))).toBe(true);
    expect(brain.walked).toBeGreaterThan(0);
  });

  it("never walks further than its wander reach from where a walk began", () => {
    const brain = createBrain(dog);
    const [, maxReach] = ANIMAL_BEHAVIOUR.dog.wanderM;
    let start = { x: brain.follower.x, z: brain.follower.z };
    for (let t = 0; t < LONG_S; t += DT) {
      const wasResting = isResting(brain.activity);
      stepBrain(brain, DT, openWorld(), false);
      if (wasResting && brain.activity === "walk")
        start = { x: brain.follower.x, z: brain.follower.z };
      const gone = Math.hypot(brain.follower.x - start.x, brain.follower.z - start.z);
      expect(gone).toBeLessThanOrEqual(maxReach + 0.01);
    }
  });

  it("does the same thing from the same seed", () => {
    const a = createBrain(cat);
    const b = createBrain(cat);
    run(a, LONG_S / 2, openWorld());
    run(b, LONG_S / 2, openWorld());
    expect(a.follower.x).toBeCloseTo(b.follower.x);
    expect(a.activity).toBe(b.activity);
  });

  it("stays put when no wander target can be stood on", () => {
    const brain = createBrain(cat);
    run(brain, LONG_S, { ...openWorld(), canStand: () => false });
    expect(brain.follower.x).toBe(cat.start.x);
    expect(brain.follower.z).toBe(cat.start.z);
  });
});

describe("with the player around", () => {
  it("a cat runs away from a player who comes too close", () => {
    const brain = createBrain(cat);
    const flee = ANIMAL_BEHAVIOUR.cat.flee;
    if (flee === null) throw new Error("cats flee");
    const player = { x: brain.follower.x + flee.fromM / 2, z: brain.follower.z };
    stepBrain(brain, DT, openWorld(player), false);
    expect(brain.activity).toBe("run");
    run(brain, LONG_S / 10, openWorld(player));
    expect(Math.hypot(brain.follower.x - player.x, brain.follower.z - player.z)).toBeGreaterThan(
      flee.fromM,
    );
  });

  it("a dog sometimes follows the player and keeps a little distance", () => {
    const follow = ANIMAL_BEHAVIOUR.dog.follow;
    if (follow === null) throw new Error("dogs follow");
    const player = { x: 5, z: 0 };
    let followed = false;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const brain = createBrain({ ...dog, seed });
      for (let t = 0; t < LONG_S; t += DT) {
        stepBrain(brain, DT, openWorld(player), false);
        if (brain.activity === "follow") followed = true;
        const gap = Math.hypot(brain.follower.x - player.x, brain.follower.z - player.z);
        if (brain.activity === "follow" && !brain.follower.moving && gap < player.x) {
          expect(gap).toBeGreaterThanOrEqual(follow.keepM - 0.05);
        }
      }
    }
    expect(followed).toBe(true);
  });
});

describe("under reduced motion", () => {
  it("nothing walks: every animal rests where it is", () => {
    for (const spec of ANIMALS) {
      const brain = createBrain(spec);
      run(brain, LONG_S, openWorld({ x: spec.start.x + 0.5, z: spec.start.z }), true);
      expect(isResting(brain.activity)).toBe(true);
      expect(brain.follower.x).toBe(spec.start.x);
      expect(brain.follower.z).toBe(spec.start.z);
    }
  });
});
