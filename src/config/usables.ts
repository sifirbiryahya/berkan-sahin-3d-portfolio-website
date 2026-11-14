import type { DistrictId } from "./districts";
import { GYM_USABLES } from "./gym/usables";
import { PARK_USABLES } from "./park/usables";
import type { SquareTarget } from "./squareLife";

/**
 * Things the character can use (stage 12C, docs/adr/0019): a list per district that the "Aletler"
 * menu of the bar shows, and the words said about seats and apparatus (the status line and the
 * button names). The fun fair adds its list here. Plain data.
 */

export interface Usable {
  id: string;
  /** Turkish name, the visible text of the menu button. */
  label: string;
  /** What happens, said after the name in the button's accessible name ("Kaydırak: karakter kayar"). */
  hint: string;
  /** What a click on it would aim at: the walk goes there and the use starts on arrival. */
  target: SquareTarget;
  /** The height (metres) of the point the end-to-end tests click on. */
  probeHeightM: number;
}

/** The usables of each district that has some (a district not listed has none). */
export const DISTRICT_USABLES: Partial<Record<DistrictId, readonly Usable[]>> = {
  park: PARK_USABLES,
  gym: GYM_USABLES,
};

/** Every usable of every district. */
export const ALL_USABLES: readonly Usable[] = Object.values(DISTRICT_USABLES).flat();

/** What a visitor hears about a kind of seat: its name, and what is said when it is taken. */
export const SEAT_TEXT = {
  bench: { label: "Bank", started: "Banka oturuldu." },
  swing: { label: "Salıncak", started: "Salıncağa binildi." },
  seesaw: { label: "Tahterevalli", started: "Tahterevalliye binildi." },
} as const;

/** Said when the character stands up from a seat or breaks off an apparatus. */
export const STAND_UP_TEXT = "Kalkıldı.";

/** The menu and the stand-up button of the bar. */
export const ACTIVITY_TEXT = {
  menuLabel: "Aletler",
  listLabel: "Kullanılabilir aletler",
  standUp: "Kalk",
  /** Accessible name of the stand-up button: starts with the visible name (WCAG 2.5.3). */
  standUpLabel: "Kalk: karakter ayağa kalkar",
} as const;

/** The accessible name of a usable's button: it starts with the visible name (WCAG 2.5.3). */
export function usableButtonLabel(usable: Usable): string {
  return `${usable.label}: ${usable.hint}`;
}
