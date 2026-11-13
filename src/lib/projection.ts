/**
 * What a room's projector throws on its wall (docs/adr/0014, docs/adr/0015): plain data, built from
 * the validated content by pure functions (`cvProjection`, `aboutProjection`, `contactProjection`,
 * `postsFeed`) and drawn by the 3D side. Everything is text or a same-origin picture path; the
 * layout decides how it wraps.
 */

/** One thing inside a section of a document. */
export type ProjectionBlock =
  /** Running text (the career goal, an introduction). */
  | { kind: "paragraph"; text: string }
  /** A title in bold with smaller lines under it (a degree and its school, a job and its year). */
  | { kind: "entry"; title: string; lines: readonly string[] }
  /** One item of a list (what was done in a job, an interest). */
  | { kind: "bullet"; text: string }
  /** A named group and what is in it (a kind of skill and the skills). */
  | { kind: "group"; label: string; text: string };

export interface ProjectionSection {
  /** Stable within one projection (tests and keys); not shown. */
  id: string;
  heading: string;
  blocks: readonly ProjectionBlock[];
}

/**
 * A page of text on the wall: a photo (the CV only), a name and a line under it on the left of the top band, contact
 * lines on its right (none on most walls), then the sections flowing through `columns` columns.
 */
export interface DocumentProjection {
  name: string;
  title: string;
  contact: readonly string[];
  sections: readonly ProjectionSection[];
  /** The owner's photo at the left of the top band (the CV only): a same-origin path. */
  photo?: { src: string };
  columns: number;
  /**
   * The largest size the sections may be drawn at, as a multiple of the layout's own (1 for the
   * CV): a short page grows to fill its wall, as far as it still fits.
   */
  maxScale: number;
}

/** One post of the feed on the wall of the posts room. */
export interface FeedItem {
  slug: string;
  title: string;
  /** Already formatted for reading ("8 Nisan 2025"). */
  date: string;
  excerpt: string;
  /**
   * A same-origin path under /images/posts/ (drawn on a canvas, so it must not taint it); null for
   * a video post without a cover, whose first frame is drawn instead.
   */
  coverSrc: string | null;
  /** A video post's same-origin video under /videos/posts/ (the card shows a play sign); else null. */
  videoSrc: string | null;
  /** Sample text: the card carries the same "Yer tutucu" tag as the page's card. */
  placeholder: boolean;
}

/** The posts as a feed, newest first: a heading and the posts under each other. */
export interface FeedProjection {
  heading: string;
  subtitle: string;
  items: readonly FeedItem[];
}

export type RoomProjection =
  { kind: "document"; doc: DocumentProjection } | { kind: "feed"; feed: FeedProjection };
