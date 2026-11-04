/** Constants for the posts ("Paylaşımlar") section. UI strings are Turkish by design. */

/** Directory of the MDX posts, relative to the project root (the server's working directory). */
export const POSTS_DIR = "src/content/posts";

/** Folder under public/ that holds post covers. A cover path in frontmatter must start with it. */
export const POST_COVER_PUBLIC_PREFIX = "/images/posts/";

/** Cover images are 16:9 (the `Card` media slot is `aspect-video`). */
export const POST_COVER = { width: 1200, height: 675 } as const;

/** `sizes` hints for the cover image: a grid card and the post page (text column width). */
export const POST_COVER_SIZES = {
  card: "(min-width: 1024px) 280px, (min-width: 640px) 45vw, 90vw",
  page: "(min-width: 1024px) 42rem, 100vw",
} as const;

/** Average silent reading speed used for the "N dk okuma" estimate. */
export const READING_WORDS_PER_MINUTE = 200;

export const POST_LIMITS = {
  titleMax: 120,
  excerptMax: 240,
  tagsMax: 6,
  tagMax: 30,
} as const;

/** Covers of the first grid row load eagerly (they are the largest contentful paint). */
export const POST_GRID_EAGER_COVERS = 3;

/** Largest height of the scrolling post grid on wide screens (CSS length). */
export const POST_GRID_MAX_HEIGHT = "min(62dvh, 40rem)";

export const POSTS_TEXT = {
  heading: "Paylaşımlar",
  subtitle: "Düşüncelerim, deneyimlerim, günlük hayatımdan kesitler",
  gridLabel: "Yazı listesi",
  empty: "Henüz yayınlanmış bir yazı yok.",
  back: "Paylaşımlar",
  navLabel: "Yazılar arasında gezinme",
  previous: "Önceki yazı",
  next: "Sonraki yazı",
  readingTime: (minutes: number) => `${minutes} dk okuma`,
} as const;
