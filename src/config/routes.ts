export const ROUTES = {
  square: "/",
  about: "/hakkimda",
  cv: "/cv",
  posts: "/paylasimlar",
  contact: "/iletisim",
} as const;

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
