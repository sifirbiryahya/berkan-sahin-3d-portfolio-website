import { beforeEach, describe, expect, it } from "vitest";

import { highlightedHouse, useInteractionStore } from "./interaction";

beforeEach(() => {
  useInteractionStore.getState().reset();
});

describe("interaction store", () => {
  it("starts with nothing hovered or focused and the hint not yet dismissed", () => {
    const state = useInteractionStore.getState();
    expect(highlightedHouse(state)).toBeNull();
    expect(state.hintDismissed).toBe(false);
  });

  it("lights up the hovered house, and the focused one when nothing is hovered", () => {
    const store = useInteractionStore.getState();
    store.setFocused("cv");
    expect(highlightedHouse(useInteractionStore.getState())).toBe("cv");

    store.setHovered("posts");
    expect(highlightedHouse(useInteractionStore.getState())).toBe("posts");

    store.setHovered(null);
    expect(highlightedHouse(useInteractionStore.getState())).toBe("cv");
  });

  it("does not notify when the value did not change", () => {
    let notifications = 0;
    const unsubscribe = useInteractionStore.subscribe(() => {
      notifications += 1;
    });
    const store = useInteractionStore.getState();

    store.setHovered("cv");
    store.setHovered("cv");
    store.setFocused(null);
    store.dismissHint();
    store.dismissHint();
    unsubscribe();

    expect(notifications).toBe(2);
  });

  it("reset clears everything", () => {
    const store = useInteractionStore.getState();
    store.setHovered("about");
    store.dismissHint();
    store.reset();

    expect(useInteractionStore.getState()).toMatchObject({
      hoveredHouseId: null,
      focusedHouseId: null,
      hintDismissed: false,
    });
  });
});
