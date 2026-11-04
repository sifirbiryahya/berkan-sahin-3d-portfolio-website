import type { Route } from "next";

export const ROUTES = {
  square: "/",
  about: "/hakkimda",
  cv: "/cv",
  posts: "/paylasimlar",
  contact: "/iletisim",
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
