import type { Usable } from "../usables";
import { gardenBenchSeatId } from "./structures";

/**
 * What the character can use in the garden, listed in the "Aletler" menu (stage 15E'): a bench
 * by the fire pit (a click on any of the garden's benches means the same). Plain data.
 */
export const GARDEN_USABLES: readonly Usable[] = [
  {
    id: "garden-bench",
    label: "Bank",
    hint: "karakter ateşin yanında oturur",
    target: { kind: "seat", seatId: gardenBenchSeatId("firepit-north") },
    probeHeightM: 0.5,
  },
];
