import type { Usable } from "../usables";

/**
 * What the character can use in the park, listed in the "Aletler" menu (stage 12C): the targets
 * are seats and apparatus of `squareLife.ts` (a click on them means the same). The names, hints and
 * test click heights are plain data; the menu never needs the 3D side to list them.
 */
export const PARK_USABLES: readonly Usable[] = [
  {
    id: "swing",
    label: "Salıncak",
    hint: "karakter biner",
    target: { kind: "seat", seatId: "swing:1" },
    probeHeightM: 1.2,
  },
  {
    id: "slide",
    label: "Kaydırak",
    hint: "karakter kayar",
    target: { kind: "apparatus", apparatusId: "slide" },
    probeHeightM: 1.2,
  },
  {
    id: "monkey-bars",
    label: "Monkey bar",
    labelLang: "en",
    hint: "karakter asılıp geçer",
    target: { kind: "apparatus", apparatusId: "monkey-bars" },
    probeHeightM: 1.5,
  },
  {
    id: "seesaw",
    label: "Tahterevalli",
    hint: "karakter biner",
    target: { kind: "seat", seatId: "seesaw:1" },
    probeHeightM: 0.5,
  },
  {
    id: "bench",
    label: "Bank",
    hint: "karakter oturur",
    target: { kind: "seat", seatId: "park-bench:swings" },
    probeHeightM: 0.5,
  },
];
