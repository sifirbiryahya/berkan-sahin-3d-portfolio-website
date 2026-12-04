import { describe, expect, it } from "vitest";

import { GYM_STATIONS, STATION_IDS, stationById } from "./stations";
import { GYM_USABLES } from "./usables";

/** The "Aletler" list's order (stage 16E): free weights, machines, cardio, then the sand bench. */
const ORDER = [
  STATION_IDS.benchPress,
  STATION_IDS.squat,
  STATION_IDS.shoulderPress,
  STATION_IDS.lateralRaise,
  STATION_IDS.dumbbellCurl,
  STATION_IDS.ezCurl,
  STATION_IDS.pullup,
  STATION_IDS.situp,
  STATION_IDS.pecDeck,
  STATION_IDS.latPulldown,
  STATION_IDS.seatedRow,
  STATION_IDS.legPress,
  STATION_IDS.legExtension,
  STATION_IDS.legCurl,
  STATION_IDS.treadmill,
  STATION_IDS.bike,
  "gym-bench",
];
/** Names the gym's regulars use in English: marked so they are read as such (WCAG 3.1.2). */
const ENGLISH = new Set<string>([
  STATION_IDS.benchPress,
  STATION_IDS.squat,
  STATION_IDS.pecDeck,
  STATION_IDS.latPulldown,
  STATION_IDS.legPress,
]);

describe("the gym's usables (the Aletler menu)", () => {
  it("lists every station once, free weights first, then the machines, the cardio and the sand bench", () => {
    expect(GYM_USABLES.map((usable) => usable.id)).toEqual(ORDER);
    const stations = GYM_USABLES.filter((usable) => usable.target.kind === "station");
    expect(stations).toHaveLength(GYM_STATIONS.length);
  });

  it("names each station as the station does and aims at it", () => {
    for (const usable of GYM_USABLES) {
      if (usable.target.kind !== "station") continue;
      const station = stationById(usable.target.stationId);
      expect(station?.id, usable.id).toBe(usable.id);
      expect(usable.label, usable.id).toBe(station?.label);
    }
  });

  it("marks the English names and gives every entry a Turkish hint and a click height", () => {
    for (const usable of GYM_USABLES) {
      expect(usable.labelLang === "en", usable.id).toBe(ENGLISH.has(usable.id));
      expect(usable.hint.length, usable.id).toBeGreaterThan(0);
      expect(usable.probeHeightM, usable.id).toBeGreaterThan(0);
    }
  });
});
