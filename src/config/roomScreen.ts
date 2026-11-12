/**
 * The projection of a walkable room (docs/adr/0013, docs/adr/0014): the whole CV thrown on a bare
 * stretch of wall by a projector under the ceiling. How its picture is laid out and drawn, and the
 * beam of light. Plain data: vertical sizes are shares of the picture's height, horizontal ones
 * shares of its width; colours are sRGB hex strings.
 */
export const ROOM_SCREEN = {
  /** Width over height of the picture (the projection on the wall has the same shape). */
  aspect: 2,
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
    /** The sections flow through this many columns, `gutter` (share of the width) apart. */
    columns: 3,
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
  },

  /** The picture breathes a little (not under reduced motion): brightness between `low` and 1. */
  pulse: { low: 0.95, periodS: 5 },

  /** The cone of light from the projector's lens to the picture. */
  beam: { color: "#cfe4ff", opacity: 0.045 },
} as const;

/** Turkish headings of the projection's sections (the CV page's own). */
export const ROOM_SCREEN_TEXT = {
  profile: "Profil",
  education: "Eğitim",
  experience: "Deneyim",
  skills: "Yetenekler",
  hobbies: "İlgi Alanları",
  bullet: "•",
} as const;
