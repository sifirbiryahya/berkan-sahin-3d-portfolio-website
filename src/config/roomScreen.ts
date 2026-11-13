/**
 * The projection of a walkable room (docs/adr/0013, docs/adr/0014): the whole CV thrown on a bare
 * stretch of wall by a projector under the ceiling. How its picture is laid out and drawn, and the
 * beam of light. Plain data: vertical sizes are shares of the picture's height, horizontal ones
 * shares of its width; colours are sRGB hex strings.
 */
export const ROOM_SCREEN = {
  /**
   * Width over height of the About and Contact pictures. Every document's picture takes the shape
   * of its screen on the wall (`documentAspect`); the CV's is taller (1.75).
   */
  aspect: 2,
  /** The narrowest document picture: the texture memory budget is taken at this shape. */
  minAspect: 1.75,
  /**
   * Width of the picture's texture per quality tier, in pixels. The CV is read from it, so even
   * the low tier gets a large one (clamped to what the GPU takes).
   */
  textureWidth: { low: 1536, medium: 2048, high: 2048 },
  /** The picture is drawn this far in front of the bare plaster it falls on (no z-fighting). */
  surfaceOutM: 0.01,
  /** The bare plaster (no panelling, no posts) reaches this far beyond the picture's sides. */
  plainMarginM: 0.1,

  /** The layout of the picture: the name and the contact on top, the sections in columns. */
  layout: {
    /** Left and right margin (share of the width). */
    marginX: 0.04,
    nameY: 0.1,
    nameSize: 0.072,
    titleY: 0.155,
    titleSize: 0.036,
    /** The contact lines, right-aligned beside the name. */
    contactY: 0.085,
    contactStep: 0.05,
    contactSize: 0.032,
    ruleY: 0.185,
    ruleHeight: 0.003,
    /**
     * The owner's photo at the left of the top band (the CV only): a square `size` high from
     * `top`, with rounded corners and a thin gold frame; the name and the title start `gap` right
     * of it. Shares of the height.
     */
    photo: { top: 0.025, size: 0.145, gap: 0.025, radius: 0.012, frame: 0.003 },
    /** Between the columns the sections flow through (share of the width). */
    gutter: 0.03,
    columnsTop: 0.24,
    columnsBottom: 0.955,
    headingSize: 0.04,
    /** Under a heading, before its first block. */
    headingGap: 0.014,
    bodySize: 0.029,
    /** The smaller lines under an entry's title (the school, the year). */
    metaSize: 0.026,
    /** Line height as a multiple of the font size. */
    lineHeight: 1.3,
    blockGap: 0.012,
    sectionGap: 0.032,
    /** A bullet's text starts this many body sizes right of its dot. */
    bulletIndent: 1.1,
    /**
     * When the sections do not fit, every size is multiplied by `fitStep` until they do, down to
     * `minScale`; a CV too long even then would lose its last lines off the bottom (a test keeps
     * the real CV well above that).
     */
    fitStep: 0.97,
    minScale: 0.6,
    /** A single word too long for its line is drawn smaller, down to this share of its size. */
    minShrink: 0.55,
    /** The picture fades out over this share of its height at every edge: light on a wall. */
    edgeFade: 0.03,
  },

  /** How many columns the sections of each wall's document flow through. */
  columns: { cv: 3, about: 2, contact: 2 },
  /**
   * How large each wall's sections may grow. The CV's picture is taller than 2:1 (`screenUnit`):
   * it grows into the extra height as far as it still fits.
   */
  maxScale: { cv: 1.3, about: 1.9, contact: 1.9 },

  /** Every text colour is checked against the background for AA contrast (`screenLayout.test`). */
  colors: {
    background: "#0b1220",
    name: "#f2c14e",
    title: "#e8edf7",
    contact: "#e8edf7",
    heading: "#f2c14e",
    body: "#e8edf7",
    meta: "#aab6cc",
    label: "#f2c14e",
    bullet: "#f2c14e",
    rule: "#f2c14e",
    /** Behind the photo until it has loaded, and its frame. */
    photoPlaceholder: "#22304a",
    photoFrame: "#f2c14e",
  },

  /** The picture breathes a little (not under reduced motion): brightness between `low` and 1. */
  pulse: { low: 0.95, periodS: 5 },

  /** The cone of light from the projector's lens to the picture. */
  beam: { color: "#cfe4ff", opacity: 0.045 },
} as const;

/** Turkish headings of the projections' sections (the CV page's own, and the other walls'). */
export const ROOM_SCREEN_TEXT = {
  profile: "Profil",
  education: "Eğitim",
  experience: "Deneyim",
  skills: "Yetenekler",
  hobbies: "İlgi Alanları",
  aboutIntro: "Ben Kimim",
  aboutFacts: "Kısaca",
  aboutMore: "Daha Fazla",
  contactQuote: "Bir Söz",
  contactWrite: "Mesaj Yaz",
  /** The line under the heading on the contact wall (the page's own speaks of a form below it). */
  contactWallIntro: "Benimle iletişime geçmek için Mesaj yaz düğmesini kullanabilirsin.",
  contactWriteHint: "Mesaj yaz düğmesine bas; form odanın üstünde açılır.",
  /** Before the author of a quote. */
  quoteDash: "—",
  bullet: "•",
} as const;

/**
 * The posts' feed on the wall of the posts room (docs/adr/0015): the posts under each other like a
 * phone's feed, in a tall picture that scrolls. Horizontal sizes and every size of the layout are
 * shares of the picture's width (the feed is a column: its width sets the scale); the scroll is
 * measured in picture widths too, so it does not depend on the texture's size.
 */
export const ROOM_FEED = {
  /** Width over height of the picture (the screen on the wall has the same shape). */
  aspect: 0.7,
  /** Width of the picture's texture per quality tier (its height follows the aspect). */
  textureWidth: { low: 768, medium: 1024, high: 1024 },

  layout: {
    marginX: 0.07,
    /** The page's heading and subtitle at the top of the feed (they scroll away with it). */
    headingTop: 0.07,
    headingSize: 0.085,
    subtitleSize: 0.04,
    subtitleGap: 0.02,
    /** Under the subtitle, before the first post. */
    headerGap: 0.06,
    /** One post: its cover (16:9 like the covers), then the title, the date and the excerpt. */
    coverAspect: 16 / 9,
    titleSize: 0.058,
    titleMaxLines: 2,
    dateSize: 0.036,
    excerptSize: 0.044,
    excerptMaxLines: 4,
    /** Between the cover and the title, and between the text lines' blocks. */
    textGap: 0.03,
    lineGap: 0.012,
    lineHeight: 1.3,
    /** Inside a post's card, around its text. */
    padding: 0.04,
    /** Between two posts. */
    itemGap: 0.07,
    /** Below the last post. */
    bottomGap: 0.12,
    /** The frame around the selected post. */
    highlightWidth: 0.008,
    /** The "Yer tutucu" tag on the cover of a sample post: its text size, padding and inset. */
    tag: { size: 0.034, padX: 0.022, padY: 0.014, inset: 0.03 },
    /** Shown at the end of a cut excerpt or title. */
    ellipsis: "…",
    /** The picture fades out over this share of its width at every edge. */
    edgeFade: 0.035,
    /** A single word too long for its line is drawn smaller, down to this share of its size. */
    minShrink: 0.6,
  },

  scroll: {
    /** Feed widths per pixel of a mouse wheel's `deltaY` (a notch is about 100 pixels). */
    wheelWidthsPerPx: 0.0018,
    /** A wheel that counts in lines or pages: pixels per line, and a page is the picture. */
    wheelLinePx: 16,
    /** A drag that leaves the picture keeps scrolling by this much per pixel. */
    dragWidthsPerPx: 0.004,
    /** The scroll eases to where it was sent at this rate (per second). */
    easeRate: 12,
    /** Closer than this (feed widths) it simply arrives. */
    settle: 0.0005,
    /** A selected post is scrolled to this far below the top of the picture. */
    snapMargin: 0.06,
    /**
     * While the visitor scrolls freely, the selected post is the one under a line that runs from
     * this share of the picture's height (at the top of the feed) to the other (at its end), so the
     * first and the last post can both be selected.
     */
    focusFrom: 0.3,
    focusTo: 0.75,
  },

  /** Every text colour is checked against the card and the background for AA contrast. */
  colors: {
    background: "#0b1220",
    card: "#131c2e",
    coverPlaceholder: "#22304a",
    heading: "#f2c14e",
    subtitle: "#aab6cc",
    title: "#e8edf7",
    date: "#aab6cc",
    excerpt: "#e8edf7",
    highlight: "#f2c14e",
    tag: "#e8edf7",
    tagText: "#0b1220",
  },
} as const;
