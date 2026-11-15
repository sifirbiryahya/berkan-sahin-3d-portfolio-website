import type { DistrictId } from "./districts";
import { GYM_USABLES } from "./gym/usables";
import { PARK_USABLES } from "./park/usables";
import { PIER_USABLES } from "./pier/usables";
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
  /** Set when the visible name is English ("Bench press"): it is marked up so it is read as such (WCAG 3.1.2). */
  labelLang?: "en";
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
  pier: PIER_USABLES,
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

/**
 * Driving the motor boat (stage 12E): what is said when the character steps aboard, when "İn" sends
 * the boat back to its mooring, when that is broken off and when the character gets off, and the name of the button that
 * ends the ride (it replaces "Kalk" while driving, also at sea, away from "Aletler"). The name
 * starts with the visible text (WCAG 2.5.3).
 */
export const VEHICLE_TEXT = {
  boarded: "Tekneye binildi. Yön tuşlarıyla ya da denize tıklayarak sürülür.",
  returning: "İskeleye dönülüyor.",
  /** The way back was broken off (a click on the water, a key): the boat is driven again. */
  resumed: "Tekne yeniden sürülüyor.",
  left: "Tekneden inildi.",
  leave: "İn",
  leaveLabel: "İn: karakter tekneden iner",
  /** On the way back the button reads otherwise: a second press moors the boat at once. */
  leaveNow: "Hemen in",
  leaveNowLabel: "Hemen in: tekne yerine konur, karakter iskeleye çıkar",
} as const;

/**
 * The attribute that marks the panel of the stand-up button ("Kalk", "İn"): the menu hands the focus
 * to it, and while driving the letter keys steer from it (src/three/input/keyTargets.ts).
 */
export const STAND_UP_ATTRIBUTE = "data-stand-up";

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
