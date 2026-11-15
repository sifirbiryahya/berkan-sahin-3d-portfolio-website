import type { Usable } from "../usables";
import { pierBenchSeatId } from "./decor";
import { BOAT_PROBE_HEIGHT_M, PIER_BOAT } from "./names";

/**
 * What the character can use on the pier, listed in the "Aletler" menu (stage 12E): the motor boat
 * (a click on it means the same) and a bench on the deck.
 */
export const PIER_USABLES: readonly Usable[] = [
  {
    id: PIER_BOAT.id,
    label: PIER_BOAT.label,
    hint: "karakter tekneye biner ve denizde gezer",
    target: { kind: "vehicle", vehicleId: PIER_BOAT.id },
    probeHeightM: BOAT_PROBE_HEIGHT_M,
  },
  {
    id: "pier-bench",
    label: "Bank",
    hint: "karakter oturur",
    target: { kind: "seat", seatId: pierBenchSeatId("west") },
    probeHeightM: 0.5,
  },
];
