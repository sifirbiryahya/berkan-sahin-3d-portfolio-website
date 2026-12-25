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

  /**
   * The cone of light from the projector's lens to the picture: its colour and strength at the lens,
   * the share of that left where it meets the picture, how much of each side's width the soft edge
   * takes from either edge (0.5: the light falls off all the way from the middle), and into how many
   * pieces a side is cut, from the lens to the picture and from edge to edge, to carry the fade.
   */
  beam: {
    color: "#cfe4ff",
    opacity: 0.085,
    endShare: 0.12,
    softEdgeShare: 0.45,
    segments: { along: 8, across: 10 },
  },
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
 * The posts' feed on the wall display of the posts room (docs/adr/0015, docs/adr/0018): the posts
 * under each other like a social feed, one post card at a time, scrolled up from below. The
 * picture is wide (the display covers the left half of the back wall); every size of the layout is
 * a share of the picture's width, and the scroll is measured in picture widths too, so it does not
 * depend on the texture's size.
 */
export const ROOM_FEED = {
  /** Width over height of the picture (the display on the wall has the same shape). */
  aspect: 1.75,
  /** Width of the picture's texture per quality tier (its height follows the aspect). */
  textureWidth: { low: 1536, medium: 2048, high: 2048 },

  layout: {
    marginX: 0.035,
    /** The page's heading and subtitle at the top of the feed (they scroll away with it). */
    headingTop: 0.022,
    headingSize: 0.032,
    subtitleSize: 0.016,
    subtitleGap: 0.006,
    /** Under the subtitle, before the first post. */
    headerGap: 0.016,
    /**
     * One post is a card this share of the picture's height tall: under the heading at the top of
     * the feed it is whole, and further down the next one peeks in below it.
     * its cover fills the card's height on the left (cropped to this shape), the title, the date
     * and the excerpt beside it.
     */
    cardShare: 0.76,
    coverAspect: 4 / 3,
    /** Between the cover and the text column. */
    columnGap: 0.028,
    titleSize: 0.03,
    titleMaxLines: 3,
    dateSize: 0.019,
    excerptSize: 0.024,
    excerptMaxLines: 9,
    /** Above the title, and between the text lines' blocks. */
    textTop: 0.008,
    lineGap: 0.01,
    lineHeight: 1.3,
    /** Inside a post's card, around its cover and its text. */
    padding: 0.018,
    /** Between two posts. */
    itemGap: 0.025,
    /** Below the last post. */
    bottomGap: 0.06,
    /** The frame around the selected post. */
    highlightWidth: 0.004,
    /** The "Yer tutucu" tag on the cover of a sample post: its text size, padding and inset. */
    tag: { size: 0.016, padX: 0.01, padY: 0.007, inset: 0.014 },
    /** The play sign on the cover of a video post: its radius (share of the width). */
    play: {
      radius: 0.03,
      /** The triangle: its width as a share of the radius, its nudge right, its half height. */
      icon: { width: 0.9, shift: 0.12, halfHeight: 0.58 },
    },
    /** Shown at the end of a cut excerpt or title. */
    ellipsis: "…",
    /** A display has crisp edges: nothing fades. */
    edgeFade: 0,
    /** A single word too long for its line is drawn smaller, down to this share of its size. */
    minShrink: 0.6,
  },

  scroll: {
    /** Feed widths per pixel of a mouse wheel's `deltaY` (a notch is about 100 pixels). */
    wheelWidthsPerPx: 0.0012,
    /** A wheel that counts in lines or pages: pixels per line, and a page is the picture. */
    wheelLinePx: 16,
    /** A drag that leaves the picture keeps scrolling by this much per pixel. */
    dragWidthsPerPx: 0.003,
    /** The scroll eases to where it was sent at this rate (per second). */
    easeRate: 12,
    /** Closer than this (feed widths) it simply arrives. */
    settle: 0.0005,
    /** A selected post is scrolled to this far below the top of the picture. */
    snapMargin: 0.025,
    /**
     * After this long without a wheel turn or a drag (seconds), the feed settles on the nearest
     * post (or on its top), like a phone's reels.
     */
    snapDelayS: 0.18,
    /**
     * While the visitor scrolls freely, the selected post is the one under a line that runs from
     * this share of the picture's height (at the top of the feed) to the other (at its end), so the
     * first and the last post can both be selected.
     */
    focusFrom: 0.3,
    focusTo: 0.75,
  },

  /**
   * A video post without a cover shows its video's frame at `firstFrameS` (seconds). A video that
   * has not given that frame after `timeoutMs` keeps the quiet block. The frame is kept at most
   * `maxFrameWidth` pixels wide (a 4K video would hold 30 MB of page memory for a cover).
   */
  video: { firstFrameS: 0.1, timeoutMs: 8000, maxFrameWidth: 1280 },

  /**
   * The room's warm tones (cream, walnut, terracotta), not the site's night blue. Every text colour
   * is checked against the card and the background for AA contrast.
   */
  colors: {
    background: "#efe4d2",
    card: "#fbf6ee",
    coverPlaceholder: "#d9c7ad",
    heading: "#8a3f17",
    subtitle: "#6e4f33",
    title: "#3a2a1c",
    date: "#6e4f33",
    excerpt: "#3a2a1c",
    highlight: "#b8612a",
    tag: "#3a2a1c",
    tagText: "#fbf6ee",
    /** The play sign: a dark disc with a light triangle. */
    play: "rgba(30, 20, 12, 0.62)",
    playIcon: "#fbf6ee",
  },
} as const;

/**
 * The wall display the posts room shows its feed on (docs/adr/0018): a large flat screen in a thin
 * black frame, hung on the bare plaster. Metres and sRGB colours.
 */
export const ROOM_DISPLAY = {
  /** The frame around the picture: its width on every side and how far it stands off the wall. */
  bezelM: 0.035,
  depthM: 0.045,
  /** The picture sits this far in front of the frame's face (no z-fighting). */
  faceOutM: 0.002,
  frame: { color: "#141414", roughness: 0.35, metalness: 0.25 },
  /** The picture is unlit: this scales its brightness (a screen is not a white sheet in the sun). */
  brightness: 0.94,
} as const;
