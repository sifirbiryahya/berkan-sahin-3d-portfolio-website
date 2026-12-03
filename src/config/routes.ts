import type { Route } from "next";

export const ROUTES = {
  square: "/",
  about: "/hakkimda",
  cv: "/cv",
  posts: "/paylasimlar",
  contact: "/iletisim",
  /** Not a house and not in the menus: linked from the contact form's note (docs/adr/0005). */
  privacy: "/gizlilik",
  /** Not a house: the credits of the CC BY 3D models (docs/adr/0023), linked from the settings panel. */
  credits: "/kaynaklar",
} as const;

/**
 * Route of one post page: /paylasimlar/<slug>. Next's typed routes only accept literal slugs, and
 * slugs come from files at build time, so the cast is the one place that bridges the two.
 */
export function postHref(slug: string): Route {
  return `${ROUTES.posts}/${slug}` as Route;
}

export type HouseId = "about" | "cv" | "posts" | "contact";

export interface House {
  readonly id: HouseId;
  /** Turkish UI label, shown on the house sign and in navigation. */
  readonly label: string;
  readonly href: (typeof ROUTES)[HouseId];
}

/** The four houses around the square; each one is an interior page. */
export const HOUSES: readonly House[] = [
  { id: "about", label: "Hakkımda", href: ROUTES.about },
  { id: "cv", label: "CV", href: ROUTES.cv },
  { id: "posts", label: "Paylaşımlar", href: ROUTES.posts },
  { id: "contact", label: "İletişim", href: ROUTES.contact },
];

/** Is this string the id of a house? (A guard instead of a cast, for ids read out of strings.) */
export function isHouseId(value: string): value is HouseId {
  return HOUSES.some((house) => house.id === value);
}

/**
 * One value per house, built from the house id. The object literal is checked by the compiler: a
 * fifth house added to `HouseId` makes this fail to compile until it is listed here too.
 */
export function mapHouses<T>(make: (id: HouseId) => T): Record<HouseId, T> {
  return { about: make("about"), cv: make("cv"), posts: make("posts"), contact: make("contact") };
}
