import { describe, expect, it } from "vitest";

import { ROUTE, type ApparatusRouteSpec } from "@/config/apparatus";
import { degToRad } from "@/lib/geometry";
import { PARK_APPARATUS } from "@/config/park";

import { buildRoute, createRouteSample, routeExit, sampleRoute } from "./route";

const DT = 1 / 60;

/** A straight walk, a climb and a chute that speeds up. */
const SPEC: ApparatusRouteSpec = {
  start: { x: 0, y: 0, z: 0 },
  steps: [
    { to: { x: 0, y: 0, z: 2 }, posture: "stand", speedMps: 1 },
    { to: { x: 0, y: 2, z: 2 }, posture: "climb", speedMps: 1 },
    {
      to: { x: 4, y: 0, z: 2 },
      posture: "slide",
      speedMps: 0.5,
      endSpeedMps: 4,
      followSlope: true,
    },
  ],
  exitYawDeg: 90,
};

describe("buildRoute", () => {
  const route = buildRoute(SPEC);

  it("takes as long as its stretches: steady ones at their speed, changing ones at the mean", () => {
    const [walk, climb, chute] = route.stretches;
    expect(walk?.durationS).toBeCloseTo(2, 9);
    expect(climb?.durationS).toBeCloseTo(2, 9);
    const chuteLength = Math.hypot(4, 2);
    expect(chute?.durationS).toBeCloseTo(chuteLength / ((0.5 + 4) / 2), 9);
    expect(route.totalS).toBeCloseTo(
      route.stretches.reduce((sum, stretch) => sum + stretch.durationS, 0),
      9,
    );
  });

  it("faces the way each stretch goes, keeps the facing on a straight climb and leans on a slope", () => {
    const [walk, climb, chute] = route.stretches;
    expect(walk?.yaw).toBeCloseTo(0, 9);
    // Straight up: no direction of its own, the facing of the stretch before.
    expect(climb?.yaw).toBeCloseTo(walk?.yaw ?? NaN, 9);
    expect(chute?.yaw).toBeCloseTo(degToRad(90), 9);
    expect(climb?.pitch).toBe(0);
    expect(chute?.pitch).toBeCloseTo(Math.atan2(2, 4), 9);
  });

  it("ends where its last stretch does", () => {
    expect(routeExit(route)).toEqual({ x: 4, y: 0, z: 2 });
  });
});

describe("sampleRoute", () => {
  const route = buildRoute(SPEC);

  it("starts at the start and is not done", () => {
    const sample = sampleRoute(route, 0);
    expect(sample.position).toEqual({ x: 0, y: 0, z: 0 });
    expect(sample.done).toBe(false);
    expect(sample.posture).toBe("stand");
  });

  it("moves continuously: never farther in a frame than its top speed allows", () => {
    const out = createRouteSample();
    let last = { ...sampleRoute(route, 0, out).position };
    const top = Math.max(...route.stretches.map((stretch) => stretch.endSpeedMps));
    for (let t = DT; t <= route.totalS + DT; t += DT) {
      const { position } = sampleRoute(route, t, out);
      const jump = Math.hypot(position.x - last.x, position.y - last.y, position.z - last.z);
      expect(jump, `t = ${t.toFixed(2)}`).toBeLessThanOrEqual(top * DT * 1.01);
      last = { ...position };
    }
  });

  it("turns smoothly into the next stretch: the facing never jumps", () => {
    const out = createRouteSample();
    let last = sampleRoute(route, 0, out).yaw;
    for (let t = DT; t < route.totalS; t += DT) {
      const { yaw } = sampleRoute(route, t, out);
      expect(Math.abs(yaw - last)).toBeLessThan(degToRad(10));
      last = yaw;
    }
  });

  it("changes the posture where the stretches change, in order", () => {
    const seen: string[] = [];
    const out = createRouteSample();
    for (let t = 0; t < route.totalS; t += DT) {
      const { posture } = sampleRoute(route, t, out);
      if (seen[seen.length - 1] !== posture) seen.push(posture);
    }
    expect(seen).toEqual(["stand", "climb", "slide"]);
  });

  it("speeds up along a changing stretch", () => {
    const chute = route.stretches[2];
    if (!chute) throw new Error("no chute");
    const early = sampleRoute(route, chute.startS + chute.durationS * 0.1).speedMps;
    const late = sampleRoute(route, chute.startS + chute.durationS * 0.9).speedMps;
    expect(late).toBeGreaterThan(early);
    expect(early).toBeGreaterThanOrEqual(chute.startSpeedMps);
    expect(late).toBeLessThanOrEqual(chute.endSpeedMps);
  });

  it("is done at the end: standing at the exit, facing the exit's way", () => {
    const sample = sampleRoute(route, route.totalS);
    expect(sample.done).toBe(true);
    expect(sample.position).toEqual({ x: 4, y: 0, z: 2 });
    expect(sample.yaw).toBeCloseTo(degToRad(90), 9);
    expect(sample.posture).toBe("stand");
    expect(sampleRoute(route, route.totalS + 10).done).toBe(true);
  });

  it("writes into the sample it is given", () => {
    const out = createRouteSample();
    expect(sampleRoute(route, 1, out)).toBe(out);
  });
});

describe("the routes of the park's apparatus", () => {
  const MAX_STEP_PER_FRAME_M = 0.2;

  it.each(PARK_APPARATUS.map((apparatus) => [apparatus.id, apparatus] as const))(
    "%s: starts at its approach, never jumps, ends on the ground and takes a few seconds",
    (_id, apparatus) => {
      const route = buildRoute(apparatus.route);
      expect(route.start).toEqual(apparatus.approach);
      expect(route.totalS).toBeGreaterThan(3);
      expect(route.totalS).toBeLessThan(30);
      expect(routeExit(route).y).toBe(0);
      const out = createRouteSample();
      let last = { ...sampleRoute(route, 0, out).position };
      for (let t = DT; t < route.totalS; t += DT) {
        const { position } = sampleRoute(route, t, out);
        const jump = Math.hypot(position.x - last.x, position.y - last.y, position.z - last.z);
        expect(jump).toBeLessThan(MAX_STEP_PER_FRAME_M);
        last = { ...position };
      }
    },
  );

  it("the slide: climbs, stands on the platform, slides down speeding up and stands at the foot", () => {
    const slide = PARK_APPARATUS.find((apparatus) => apparatus.id === "slide");
    if (!slide) throw new Error("no slide");
    const route = buildRoute(slide.route);
    expect(route.stretches.map((stretch) => stretch.posture)).toEqual([
      "stand",
      "climb",
      "stand",
      "stand",
      "slide",
      "stand",
    ]);
    const chute = route.stretches.find((stretch) => stretch.posture === "slide");
    expect(chute?.endSpeedMps).toBeGreaterThan(chute?.startSpeedMps ?? Infinity);
    expect(chute?.pitch).toBeGreaterThan(0);
    const top = Math.max(...route.stretches.map((stretch) => stretch.to.y));
    expect(top).toBeGreaterThan(2);
  });

  it("the monkey bars: climb the step, hang along the rungs, drop at the far end", () => {
    const bars = PARK_APPARATUS.find((apparatus) => apparatus.id === "monkey-bars");
    if (!bars) throw new Error("no monkey bars");
    const route = buildRoute(bars.route);
    const postures = route.stretches.map((stretch) => stretch.posture);
    expect(postures).toEqual(["stand", "climb", "hang", "hang", "stand"]);
    const hanging = route.stretches.filter((stretch) => stretch.posture === "hang");
    // Hanging, the feet stay at one height all along the rungs, east of where they began.
    expect(hanging[1]?.from.y).toBeCloseTo(hanging[1]?.to.y ?? NaN, 9);
    expect((hanging[1]?.to.x ?? 0) - (hanging[1]?.from.x ?? 0)).toBeGreaterThan(3);
  });
});

describe("ROUTE", () => {
  it("has a turn time and a direction threshold", () => {
    expect(ROUTE.turnS).toBeGreaterThan(0);
    expect(ROUTE.minDirectionM).toBeGreaterThan(0);
  });
});
