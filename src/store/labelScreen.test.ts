import { afterEach, describe, expect, it, vi } from "vitest";

import { getLabelFrame, hideLabels, publishLabelFrame, subscribeLabelFrame } from "./labelScreen";

afterEach(() => {
  hideLabels();
});

describe("label frame", () => {
  it("has one hidden placement per house to begin with", () => {
    const frame = getLabelFrame();
    expect(Object.keys(frame).sort()).toEqual(["about", "contact", "cv", "posts"]);
    expect(frame.cv).toEqual({ x: 0, y: 0, visible: false });
  });

  it("hands listeners the shared frame when published, until they unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLabelFrame(listener);

    getLabelFrame().cv.x = 120;
    publishLabelFrame();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]?.[0]).toBe(getLabelFrame());

    unsubscribe();
    publishLabelFrame();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("hideLabels hides every label and tells the listeners", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLabelFrame(listener);
    getLabelFrame().about.visible = true;

    hideLabels();
    unsubscribe();

    expect(getLabelFrame().about.visible).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
