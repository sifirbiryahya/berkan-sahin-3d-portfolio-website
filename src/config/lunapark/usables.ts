import type { Usable } from "../usables";
import { BALLOON_GAME } from "./balloonRules";
import {
  BALLOON_PROBE_HEIGHT_M,
  BUMPER,
  BUMPER_PROBE_HEIGHT_M,
  lunaparkBenchSeatId,
  RIDE_LABELS,
  RIDE_PROBE_HEIGHT_M,
} from "./names";

/**
 * What the character can use in the fun fair, listed in the "Aletler" menu (stage 12F): the rides (a click on them means the same) and a bench by the path.
 */
export const LUNAPARK_USABLES: readonly Usable[] = [
  {
    id: "wheel",
    label: RIDE_LABELS.wheel,
    hint: "karakter kabine biner ve yukarı çıkar",
    target: { kind: "ride", rideId: "wheel" },
    probeHeightM: RIDE_PROBE_HEIGHT_M.wheel,
  },
  {
    id: "carousel",
    label: RIDE_LABELS.carousel,
    hint: "karakter ata biner ve döner",
    target: { kind: "ride", rideId: "carousel" },
    probeHeightM: RIDE_PROBE_HEIGHT_M.carousel,
  },
  {
    id: "ship",
    label: RIDE_LABELS.ship,
    hint: "karakter gemiye biner ve sallanır",
    target: { kind: "ride", rideId: "ship" },
    probeHeightM: RIDE_PROBE_HEIGHT_M.ship,
  },
  {
    id: "coaster",
    label: RIDE_LABELS.coaster,
    hint: "karakter trene biner ve rayda döner",
    target: { kind: "ride", rideId: "coaster" },
    probeHeightM: RIDE_PROBE_HEIGHT_M.coaster,
  },
  {
    id: BUMPER.id,
    label: BUMPER.label,
    hint: "karakter arabaya biner ve pistte sürer",
    target: { kind: "vehicle", vehicleId: BUMPER.id },
    probeHeightM: BUMPER_PROBE_HEIGHT_M,
  },
  {
    id: BALLOON_GAME.id,
    label: BALLOON_GAME.label,
    hint: "karakter tezgâha gider, ok atarak balon patlatılır",
    target: { kind: "game", gameId: BALLOON_GAME.id },
    probeHeightM: BALLOON_PROBE_HEIGHT_M,
  },
  {
    id: "lunapark-bench",
    label: "Bank",
    hint: "karakter oturur",
    target: { kind: "seat", seatId: lunaparkBenchSeatId("n-west") },
    probeHeightM: 0.5,
  },
];
