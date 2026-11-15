/** Constants for the posts ("Paylaşımlar") section. UI strings are Turkish by design. */

/** Directory of the MDX posts, relative to the project root (the server's working directory). */
export const POSTS_DIR = "src/content/posts";

/** Folder under public/ that holds post covers. A cover path in frontmatter must start with it. */
export const POST_COVER_PUBLIC_PREFIX = "/images/posts/";

/** Folder under public/ that holds post videos, and the formats a video may be in. */
export const POST_VIDEO_PUBLIC_PREFIX = "/videos/posts/";
export const POST_VIDEO_EXTENSIONS = [".mp4", ".webm"] as const;
/**
 * The bytes each video format starts with: the build reads them so a file whose name lies about
 * its format (a WebM named .mp4, which Safari refuses) fails instead of shipping.
 */
export const POST_VIDEO_SIGNATURES: Record<
  (typeof POST_VIDEO_EXTENSIONS)[number],
  { offset: number; bytes: readonly number[] }
> = {
  /** ISO base media: the `ftyp` box name after the 4-byte box size. */
  ".mp4": { offset: 4, bytes: [0x66, 0x74, 0x79, 0x70] },
  /** Matroska/WebM: the EBML header id. */
  ".webm": { offset: 0, bytes: [0x1a, 0x45, 0xdf, 0xa3] },
};
/** Image formats a cover or gallery photo may be in (no SVG: it is served unoptimised). */
export const POST_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".avif"] as const;
/** Captions of a video post: WebVTT, next to the video. */
export const POST_CAPTIONS_EXTENSION = ".vtt";
export const POST_CAPTIONS = { srcLang: "tr", label: "Türkçe" } as const;
/**
 * Appended to a video's path where it stands in for a missing cover (the page's card): the browser
 * shows the frame at this time (seconds, a media fragment) instead of a blank box.
 */
export const POST_VIDEO_FIRST_FRAME_FRAGMENT = "#t=0.1";

/** Cover images are 16:9 (the `Card` media slot is `aspect-video`). */
export const POST_COVER = { width: 1200, height: 675 } as const;

/** `sizes` hints for the cover image: a grid card and the post page (text column width). */
export const POST_COVER_SIZES = {
  card: "(min-width: 1024px) 280px, (min-width: 640px) 45vw, 90vw",
  page: "(min-width: 1024px) 42rem, 100vw",
} as const;

/** Gallery photos inside a post are 16:9 like the cover; `sizes` is the post page text column. */
export const POST_GALLERY = {
  ...POST_COVER,
  sizes: POST_COVER_SIZES.page,
} as const;

/** Average silent reading speed used for the "N dk okuma" estimate. */
export const READING_WORDS_PER_MINUTE = 200;

export const POST_LIMITS = {
  titleMax: 120,
  excerptMax: 240,
  tagsMax: 6,
  tagMax: 30,
  /** Most photos one post may show below its cover. */
  galleryMax: 8,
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
  /** On a video post's card: says the post is a video (the play sign is decorative). */
  videoBadge: "Video",
  /** Accessible name of a post page's photo list. */
  galleryLabel: "Fotoğraflar",
} as const;
