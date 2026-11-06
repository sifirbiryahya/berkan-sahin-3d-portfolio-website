import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { INTERACTION } from "@/config/interaction";

import { queuedMarkerOpacity } from "./markerPulse";

const { opacity, pulseAmplitude, pulsePeriodS } = INTERACTION.queuedMarker;

describe("queuedMarkerOpacity", () => {
  it("is still under reduced motion, whatever the time", () => {
    for (const elapsed of [0, 0.4, pulsePeriodS / 4, 3.7]) {
      expect(queuedMarkerOpacity(elapsed, true)).toBe(opacity);
    }
  });

  it("breathes around the base opacity and repeats every period", () => {
    expect(queuedMarkerOpacity(0, false)).toBeCloseTo(opacity);
    expect(queuedMarkerOpacity(pulsePeriodS / 4, false)).toBeCloseTo(opacity + pulseAmplitude);
    expect(queuedMarkerOpacity((3 * pulsePeriodS) / 4, false)).toBeCloseTo(
      opacity - pulseAmplitude,
    );
    expect(queuedMarkerOpacity(0.37 + pulsePeriodS, false)).toBeCloseTo(
      queuedMarkerOpacity(0.37, false),
    );
  });

  it("stays visible but dimmer than the target ring it stands in for", () => {
    const peak = opacity + pulseAmplitude;
    const dip = opacity - pulseAmplitude;
    expect(dip).toBeGreaterThan(0);
    expect(peak).toBeLessThan(CHARACTER.marker.startOpacity);
  });
});
