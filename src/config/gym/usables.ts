import type { Usable } from "../usables";
import { gymBenchSeatId } from "./decor";
import { STATION_IDS } from "./stations";

/**
 * What the character can use in the gym, listed in the "Aletler" menu (stage 12D): three stations
 * (the pull-up bar, the bench press, the sit-up bench) and a bench on the sand. The targets are
 * the `station` and `seat` targets of `squareLife.ts` (a click on them means the same). The names
 * are plain data; the menu never needs the 3D side to list them. "Bench press" is the name the
 * gym's regulars use (WCAG 3.1.2: the English term in a Turkish page, noted in docs/adr/0019).
 */
export const GYM_USABLES: readonly Usable[] = [
  {
    id: "pull-up",
    label: "Barfiks",
    hint: "karakter barfiks çeker",
    target: { kind: "station", stationId: STATION_IDS.pullup },
    probeHeightM: 1.5,
  },
  {
    id: "bench-press",
    label: "Bench press",
    labelLang: "en",
    hint: "karakter halter kaldırır",
    target: { kind: "station", stationId: STATION_IDS.benchPress },
    probeHeightM: 0.8,
  },
  {
    id: "sit-up",
    label: "Mekik",
    hint: "karakter mekik çeker",
    target: { kind: "station", stationId: STATION_IDS.situp },
    probeHeightM: 0.7,
  },
  {
    id: "gym-bench",
    label: "Bank",
    hint: "karakter oturur",
    target: { kind: "seat", seatId: gymBenchSeatId("north") },
    probeHeightM: 0.5,
  },
];
