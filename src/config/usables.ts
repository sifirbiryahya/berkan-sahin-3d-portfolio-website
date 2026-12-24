import type { DistrictId } from "./districts";
import { GARDEN_USABLES } from "./garden/usables";
import { GYM_USABLES } from "./gym/usables";
import { LUNAPARK_USABLES } from "./lunapark/usables";
import { BUMPER, type RideId } from "./lunapark/names";
import { PARK_USABLES } from "./park/usables";
import { PIER_BOAT } from "./pier/names";
import { PIER_USABLES } from "./pier/usables";
import type { SquareTarget } from "./squareLife";
import type { VehicleId } from "./vehicleTypes";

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
  /** The heading it stands under in a long list (Turkish); neighbours with the same one form a group. */
  group?: string;
  /** What happens, said after the name in the button's accessible name ("Kaydırak: karakter kayar"). */
  hint: string;
  /** What a click on it would aim at: the walk goes there and the use starts on arrival. */
  target: SquareTarget;
  /** The height (metres) of the point the end-to-end tests click on. */
  probeHeightM: number;
}

/** The usables of each district that has some (a district not listed has none). */
export const DISTRICT_USABLES: Partial<Record<DistrictId, readonly Usable[]>> = {
  garden: GARDEN_USABLES,
  park: PARK_USABLES,
  gym: GYM_USABLES,
  pier: PIER_USABLES,
  lunapark: LUNAPARK_USABLES,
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

/** The words about driving a vehicle; the name of a button starts with its visible text (WCAG 2.5.3). */
export interface VehicleText {
  label: string;
  boarded: string;
  /** "İn" away from the dock: the vehicle drives itself back. */
  returning: string;
  /** The way back was broken off (a click where it can drive, a key): it is driven again. */
  resumed: string;
  left: string;
  leave: string;
  leaveLabel: string;
  /** On the way back the button reads otherwise: a second press gets off at once. */
  leaveNow: string;
  leaveNowLabel: string;
}

/**
 * Driving (stage 12E, stage 18): what is said when the character gets into a vehicle, when "İn" sends
 * it back to its place, when that is broken off and when the character gets off, and the name of the
 * button that ends the ride (it replaces "Kalk" while driving, also at sea, away from "Aletler").
 */
export const VEHICLE_TEXT: Record<VehicleId, VehicleText> = {
  boat: {
    label: PIER_BOAT.label,
    boarded: "Tekneye binildi. Yön tuşlarıyla ya da denize tıklayarak sürülür.",
    returning: "İskeleye dönülüyor.",
    resumed: "Tekne yeniden sürülüyor.",
    left: "Tekneden inildi.",
    leave: "İn",
    leaveLabel: "İn: karakter tekneden iner",
    leaveNow: "Hemen in",
    leaveNowLabel: "Hemen in: tekne yerine konur, karakter iskeleye çıkar",
  },
  bumper: {
    label: BUMPER.label,
    boarded: "Çarpışan otoya binildi. Yön tuşlarıyla ya da piste tıklayarak sürülür.",
    returning: "Araba park yerine dönüyor.",
    resumed: "Araba yeniden sürülüyor.",
    left: "Çarpışan otodan inildi.",
    leave: "İn",
    leaveLabel: "İn: karakter arabadan iner",
    leaveNow: "Hemen in",
    leaveNowLabel: "Hemen in: karakter arabayı bırakıp pistten çıkar",
  },
};

/**
 * Riding the fun fair (stage 12F): what is said about each ride, and the button that ends it. The
 * name of the button starts with its visible text (WCAG 2.5.3). While the ride is being stopped the
 * button reads "Hemen in": a second press gets off at once.
 */
export const RIDE_TEXT: Record<
  RideId,
  {
    /** Said at the foot of a ride's stairs, before it is boarded. */
    climbing?: string;
    started: string;
    stopping: string;
    left: string;
  }
> = {
  wheel: {
    started: "Dönme dolaba binildi.",
    stopping: "Dolap durduruluyor. Hemen inmek için yeniden basın.",
    left: "Dönme dolaptan inildi.",
  },
  carousel: {
    started: "Atlı karıncaya binildi.",
    stopping: "Atlı karınca durduruluyor. Hemen inmek için yeniden basın.",
    left: "Atlı karıncadan inildi.",
  },
  ship: {
    climbing: "Gondolun merdiveni çıkılıyor.",
    started: "Gondola binildi.",
    stopping: "Gondol durduruluyor. Hemen inmek için yeniden basın.",
    left: "Gondoldan inildi.",
  },
  coaster: {
    climbing: "Hızlı trenin merdiveni çıkılıyor.",
    started: "Hızlı trene binildi.",
    stopping: "Tren istasyonda duracak. Hemen inmek için yeniden basın.",
    left: "Hızlı trenden inildi.",
  },
};

export const RIDE_BUTTON_TEXT = {
  leave: "İn",
  leaveLabel: "İn: karakter aletten iner",
  leaveNow: "Hemen in",
  leaveNowLabel: "Hemen in: alet durmadan karakter iner",
  /** Added to what is said on boarding when the motion setting is reduced: the ride does not move. */
  stillNote: "Hareketi azalt açık: alet çalışmıyor, karakter oturuyor.",
  /** Said when the motion setting changes while riding: the ride stops, or runs again. */
  motionOn: "Hareketi azalt açıldı: alet durdu.",
  motionOff: "Hareketi azalt kapandı: alet yeniden çalışıyor.",
} as const;

/** Shown and said when a ride that is nothing without its motion is chosen under reduced motion. */
export const RIDE_REFUSED_TEXT: Partial<Record<RideId, string>> = {
  coaster: "Hareketi azalt açık olduğu için hızlı trene binilemiyor.",
};

/** Shown and said when the character has to wait for the bumper car to drive back to its place. */
export const VEHICLE_WAIT_TEXT = "Araba yerine dönüyor, gelince binilecek.";

/** Shown and said when the character has come to the fun fair before it is built. */
export const FAIR_WAIT_TEXT = "Lunapark hazırlanıyor, hazır olunca başlanacak.";

/** A notice stays over the "Aletler" button this long. */
export const NOTICE_SHOWN_MS = 7000;

/** Added to what is said on taking a gym station when the motion setting is reduced. */
export const STATION_STILL_NOTE = "Hareketi azalt açık: karakter hareketi tekrarlamıyor.";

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
  /** While the district the character is in is still being built. */
  districtLoading: "Bölge yükleniyor…",
  /** After it, for screen readers: why "Aletler" is not there yet. */
  districtLoadingHint: "Aletler, bölge hazır olunca açılır.",
} as const;

/** A run of a list's neighbours under one heading; `from` is the place of the first in the list. */
export interface UsableGroup {
  heading: string | undefined;
  from: number;
  usables: readonly Usable[];
}

/** Splits a list into its groups, keeping the order (a list without groups is one run). */
export function groupUsables(usables: readonly Usable[]): UsableGroup[] {
  const groups: { heading: string | undefined; from: number; usables: Usable[] }[] = [];
  usables.forEach((usable, index) => {
    const last = groups.at(-1);
    if (last && last.heading === usable.group) last.usables.push(usable);
    else groups.push({ heading: usable.group, from: index, usables: [usable] });
  });
  return groups;
}

/** The accessible name of a usable's button: it starts with the visible name (WCAG 2.5.3). */
export function usableButtonLabel(usable: Usable): string {
  return `${usable.label}: ${usable.hint}`;
}
