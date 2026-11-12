/**
 * The projection screen of a walkable room (docs/adr/0013): what its summary may hold, how its
 * picture is laid out and drawn, and the beam of the projector. Plain data: sizes of the picture
 * are shares of its height, colours are sRGB hex strings.
 */
export const ROOM_SCREEN = {
  summary: {
    /** Rows under the name and the title: the screen is a summary, the panel has the rest. */
    maxRows: 3,
    /** Skills named in the "Yetenekler" row (one per skill group, in the content's order). */
    maxSkills: 6,
    /** Between the values of one row. */
    separator: " · ",
  },

  /** Width over height of the picture (the projection on the wall has the same shape). */
  aspect: 2,
  /** Width of the picture's texture per quality tier, in pixels. */
  textureWidth: { low: 512, medium: 768, high: 1024 },
  /** The picture is drawn this far in front of the bare plaster it falls on (no z-fighting). */
  surfaceOutM: 0.01,
  /** The bare plaster (no panelling, no posts) reaches this far beyond the picture's sides. */
  plainMarginM: 0.1,

  /** The layout of the picture, as shares of its height (x positions as shares of its width). */
  layout: {
    marginX: 0.07,
    nameY: 0.2,
    nameSize: 0.125,
    titleY: 0.315,
    titleSize: 0.062,
    ruleY: 0.385,
    ruleHeight: 0.006,
    ruleWidth: 0.16,
    rowsTop: 0.5,
    rowStep: 0.135,
    labelSize: 0.042,
    valueSize: 0.056,
    /** The value sits this far under its label. */
    valueDrop: 0.062,
    hintY: 0.93,
    hintSize: 0.04,
    /** A line that is too long is drawn smaller, down to this share of its size. */
    minShrink: 0.55,
  },

  /** Every text colour is checked against the background for AA contrast (`screenLayout.test`). */
  colors: {
    background: "#0b1220",
    backgroundEdge: "#101a2e",
    name: "#f2c14e",
    title: "#e8edf7",
    label: "#f2c14e",
    value: "#e8edf7",
    hint: "#aab6cc",
    rule: "#f2c14e",
  },

  /** The picture breathes a little (not under reduced motion): brightness between `low` and 1. */
  pulse: { low: 0.93, periodS: 5 },

  /** The cone of light from the projector's lens to the picture. */
  beam: { color: "#cfe4ff", opacity: 0.045 },
} as const;

/** Turkish labels of the rows the screen can show, and its closing line. */
export const ROOM_SCREEN_TEXT = {
  education: "Eğitim",
  experience: "Deneyim",
  skills: "Yetenekler",
  hint: "Ayrıntılar için perdeye dokunun ya da Enter'a basın",
} as const;
