import type { Usable } from "../usables";
import { gymBenchSeatId } from "./decor";
import { STATION_IDS, stationById } from "./stations";

/**
 * What the character can use in the gym, listed in the "Aletler" menu (stage 12D; stage 16E added
 * the real gym): the free weights first, then the machines, the cardio and a bench on the sand. The
 * targets are the `station` and `seat` targets of `squareLife.ts` (a click on them means the same).
 * The names are plain data, the stations' own (`stations.ts`); the menu never needs the 3D side to
 * list them. "Bench press", "Squat", "Pec deck", "Lat pulldown" and "Leg press" are the names the
 * gym's regulars use (WCAG 3.1.2: English terms in a Turkish page are marked, docs/adr/0019).
 */

/** The headings of the list (Turkish). */
export const GYM_USABLE_GROUPS = {
  freeWeights: "Serbest ağırlık",
  machines: "Makineler",
  cardio: "Kardiyo",
  rest: "Dinlenme",
} as const;

/** A station's entry: its name from the station, what happens and where the tests click it. */
function stationUsable(
  group: string,
  stationId: string,
  hint: string,
  probeHeightM: number,
  labelLang?: "en",
): Usable {
  const station = stationById(stationId);
  if (!station) throw new Error(`The gym has no station "${stationId}"`);
  return {
    id: station.id,
    label: station.label,
    ...(labelLang ? { labelLang } : {}),
    group,
    hint,
    target: { kind: "station", stationId: station.id },
    probeHeightM,
  };
}

export const GYM_USABLES: readonly Usable[] = [
  // Free weights
  stationUsable(
    GYM_USABLE_GROUPS.freeWeights,
    STATION_IDS.benchPress,
    "karakter halter kaldırır",
    0.8,
    "en",
  ),
  stationUsable(
    GYM_USABLE_GROUPS.freeWeights,
    STATION_IDS.squat,
    "karakter halterle çömelip kalkar",
    1.3,
    "en",
  ),
  stationUsable(
    GYM_USABLE_GROUPS.freeWeights,
    STATION_IDS.shoulderPress,
    "karakter dambılları başının üstüne iter",
    1.2,
  ),
  stationUsable(
    GYM_USABLE_GROUPS.freeWeights,
    STATION_IDS.lateralRaise,
    "karakter dambılları yana kaldırır",
    1.2,
  ),
  stationUsable(
    GYM_USABLE_GROUPS.freeWeights,
    STATION_IDS.dumbbellCurl,
    "karakter dambılları büker",
    1.2,
  ),
  stationUsable(GYM_USABLE_GROUPS.freeWeights, STATION_IDS.ezCurl, "karakter EZ barı büker", 1.2),
  stationUsable(GYM_USABLE_GROUPS.freeWeights, STATION_IDS.pullup, "karakter barfiks çeker", 1.5),
  stationUsable(GYM_USABLE_GROUPS.freeWeights, STATION_IDS.situp, "karakter mekik çeker", 0.7),
  // Machines
  stationUsable(
    GYM_USABLE_GROUPS.machines,
    STATION_IDS.pecDeck,
    "karakter kolları önde birleştirir",
    1.1,
    "en",
  ),
  stationUsable(
    GYM_USABLE_GROUPS.machines,
    STATION_IDS.latPulldown,
    "karakter barı göğsüne çeker",
    1.2,
    "en",
  ),
  stationUsable(
    GYM_USABLE_GROUPS.machines,
    STATION_IDS.seatedRow,
    "karakter kolları gövdesine çeker",
    1.1,
  ),
  stationUsable(
    GYM_USABLE_GROUPS.machines,
    STATION_IDS.legPress,
    "karakter platformu bacaklarıyla iter",
    1,
    "en",
  ),
  stationUsable(
    GYM_USABLE_GROUPS.machines,
    STATION_IDS.legExtension,
    "karakter bacaklarını öne uzatır",
    0.9,
  ),
  stationUsable(
    GYM_USABLE_GROUPS.machines,
    STATION_IDS.legCurl,
    "karakter bacaklarını geriye büker",
    0.9,
  ),
  // Cardio
  stationUsable(GYM_USABLE_GROUPS.cardio, STATION_IDS.treadmill, "karakter bantta yürür", 1.2),
  stationUsable(GYM_USABLE_GROUPS.cardio, STATION_IDS.bike, "karakter pedal çevirir", 1.1),
  // The sand
  {
    id: "gym-bench",
    label: "Bank",
    group: GYM_USABLE_GROUPS.rest,
    hint: "karakter oturur",
    target: { kind: "seat", seatId: gymBenchSeatId("north") },
    probeHeightM: 0.5,
  },
];
