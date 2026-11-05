import { AnimationClip, AnimationMixer, NumberKeyframeTrack, Object3D } from "three";
import { describe, expect, it } from "vitest";

import { createCrossfadeState, crossfadeTo, type ActionLookup } from "./crossfade";

/** A real mixer with two real clips, so the fades are three.js's own, not a stand-in. */
function setup() {
  const root = new Object3D();
  const mixer = new AnimationMixer(root);
  const clip = (name: string) =>
    new AnimationClip(name, 1, [new NumberKeyframeTrack(".position[x]", [0, 1], [0, 1])]);
  const actions = {
    idle: mixer.clipAction(clip("Idle")),
    walk: mixer.clipAction(clip("Walk")),
  };
  const lookup: ActionLookup = (animation) => actions[animation];
  return { mixer, actions, lookup };
}

describe("crossfadeTo", () => {
  it("plays the first animation, fading it in", () => {
    const { mixer, actions, lookup } = setup();
    const state = createCrossfadeState();
    expect(crossfadeTo(state, lookup, "idle", 0.5)).toBe(true);
    expect(state.current).toBe("idle");
    mixer.update(0.25);
    expect(actions.idle.isRunning()).toBe(true);
    expect(actions.idle.getEffectiveWeight()).toBeCloseTo(0.5);
    mixer.update(0.5);
    expect(actions.idle.getEffectiveWeight()).toBeCloseTo(1);
  });

  it("fades the old clip out while the new one fades in, then settles", () => {
    const { mixer, actions, lookup } = setup();
    const state = createCrossfadeState();
    crossfadeTo(state, lookup, "idle", 0.1);
    mixer.update(0.2);
    expect(crossfadeTo(state, lookup, "walk", 0.4)).toBe(true);
    mixer.update(0.2);
    const walking = actions.walk.getEffectiveWeight();
    const idling = actions.idle.getEffectiveWeight();
    expect(walking).toBeGreaterThan(0.3);
    expect(walking).toBeLessThan(0.7);
    expect(idling).toBeGreaterThan(0.3);
    expect(idling).toBeLessThan(0.7);
    mixer.update(0.5);
    expect(actions.walk.getEffectiveWeight()).toBeCloseTo(1);
    expect(actions.idle.getEffectiveWeight()).toBeCloseTo(0);
  });

  it("does nothing when the animation already plays", () => {
    const { lookup } = setup();
    const state = createCrossfadeState();
    crossfadeTo(state, lookup, "walk", 0.2);
    expect(crossfadeTo(state, lookup, "walk", 0.2)).toBe(false);
  });

  it("changes only the state when the model has no such clip (the capsule placeholder)", () => {
    const state = createCrossfadeState();
    expect(crossfadeTo(state, () => undefined, "walk", 0.2)).toBe(false);
    expect(state.current).toBe("walk");
    expect(crossfadeTo(state, () => null, "idle", 0.2)).toBe(false);
    expect(state.current).toBe("idle");
  });

  it("still fades the old clip out when the new one is missing", () => {
    const { mixer, actions } = setup();
    const state = createCrossfadeState();
    const onlyIdle: ActionLookup = (a) => (a === "idle" ? actions.idle : undefined);
    crossfadeTo(state, onlyIdle, "idle", 0.1);
    mixer.update(0.2);
    crossfadeTo(state, onlyIdle, "walk", 0.2);
    mixer.update(0.3);
    expect(actions.idle.getEffectiveWeight()).toBeCloseTo(0);
  });

  it("switches instantly with a zero duration (reduced motion)", () => {
    const { mixer, actions, lookup } = setup();
    const state = createCrossfadeState();
    crossfadeTo(state, lookup, "idle", 0);
    mixer.update(0.016);
    crossfadeTo(state, lookup, "walk", 0);
    mixer.update(0.016);
    expect(actions.walk.getEffectiveWeight()).toBeCloseTo(1);
    expect(actions.idle.getEffectiveWeight()).toBeCloseTo(0);
  });
});
