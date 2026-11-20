/**
 * Houses, doors, labels and the control hint (stage 6). Pure data: `src/three` and the DOM layer in
 * `src/components/scene` both read it (CLAUDE.md rule 4: no magic numbers).
 */

import { SQUARE_MENU_ID } from "./settings";

export const INTERACTION = {
  /**
   * A touch or pen contact is a tap (a walk command) when it is short and hardly moves. A press that
   * stays put for up to `longPressMaxMs` counts as one too (a slow tap; the long-press menu of the
   * browser is suppressed on the canvas).
   */
  tap: { maxDurationMs: 400, longPressMaxMs: 700, maxMovePx: 12 },
  /** The doors: how far they swing and how the opening is eased. */
  door: {
    openAngleDeg: 100,
    /** Exponential easing towards the target opening, per second. */
    easeRate: 5,
    /** Shutting is brisker than opening: a door pushed shut, not eased. Per second. */
    closeEaseRate: 7,
    /**
     * On the way in the door starts to shut once the character is this far in front of the door
     * plane or beyond it (the leaf then sweeps the doorway behind the character, never through it).
     */
    closeAtPlaneM: 0,
    /** The door starts to open when the character is this near its door point, in metres. */
    openDistanceM: 5,
    /** From this opening on a door counts as open (the entering phase may begin). */
    openedAt: 0.96,
    /** Below this opening a door counts as shut and stops being animated. */
    closedBelow: 0.01,
  },
  /** The warm light that falls out of an open door onto the ground in front of it. */
  doorLight: {
    color: "#ffb347",
    width: 2.6,
    length: 3.6,
    /** How far in front of the door the pool of light starts. */
    startOffset: 0.35,
    /** Height above the ground: just clear of the cobbles. */
    lift: 0.04,
    maxOpacity: 0.55,
  },
  /** The outline drawn around the house under the pointer or the focused label. */
  outline: {
    color: "#ffd27a",
    opacity: 1,
    /** How far the outline hull is pushed out along every vertex normal, in metres. */
    widthM: 0.07,
  },
  labels: {
    /** Labels stay this far inside the viewport edge, so they stay on screen and in reach. */
    edgeMarginPx: 12,
    /** Free space kept between a label and another label, the brand panel, the gear or the bar. */
    gapPx: 8,
    /** The little pointer under a label hangs this far below its box and takes room too. */
    tailPx: 7,
    /**
     * What a label must not cover: the parts of the page on top of the square (the heading panel,
     * the gear, the bar of the square). Measured when the page is laid out, not every frame.
     */
    obstacleSelectors: [
      "main > header > *",
      'button[aria-haspopup="dialog"]',
      // The quick music switch beside the gear (docs/adr/0018).
      "[data-music-toggle]",
      // The "Vazgeç" button of a walk (it appears and goes away with the walk).
      "[data-walk-cancel] > *",
      `#${SQUARE_MENU_ID} > *`,
    ] as readonly string[],
    /** At most this many covered boxes are taken into account (the plaques are placed around them). */
    maxObstacles: 8,
    /**
     * The house plaques show only while the character is within this distance of the square's
     * centre: from a district the houses are far away, and their plaques would pile up at the
     * screen's edge (docs/adr/0019).
     */
    houseRangeM: 46,
    /** ...and come back only this much closer (no blinking while walking along that circle). */
    houseRangeHysteresisM: 4,
    /**
     * While the character is inside a district, the other districts' labels show only within this
     * distance of the camera (times the screen's fit scale), and the label of the district it is in
     * is hidden (it would sit on that district's own sign).
     */
    insideRangeM: 70,
  },
  /**
   * The ring on the ground for a walk that waits for the exit to end (docs/adr/0010): the same ring
   * as the target marker (`CHARACTER.marker`), dimmer, and breathing slowly (static under reduced motion).
   */
  queuedMarker: {
    opacity: 0.5,
    /** Opacity swings by this much either way while it breathes. */
    pulseAmplitude: 0.15,
    pulsePeriodS: 1.6,
    /** Drawn with the target marker (`CHARACTER.marker.renderOrder`), above the ground decals. */
    renderOrder: 2,
  },
  hint: {
    /** The control hint is shown for this long after the scene is ready, in milliseconds. */
    visibleMs: 10_000,
    /** Media query for devices whose main pointer is a finger. */
    coarsePointerQuery: "(pointer: coarse)",
  },
} as const;

/** Turkish strings of the 3D interaction layer (UI text is Turkish, code is English). */
export const INTERACTION_TEXT = {
  hintMouse: "Sağ tık → Hedef seç",
  hintTouch: "Dokun → Hedef seç",
  homeLabel: "Ana Sayfa",
  navLabel: "Sayfalar",
  labelsRegion: "Meydandaki evler",
  statusWalking: "Karakter yürüyor. İptal etmek için Esc tuşuna basın.",
  statusWalkingTo: "yürünüyor",
  statusAtDoor: "Kapı açılıyor.",
  /** A walk asked for during the exit is waiting; Esc drops it. */
  statusQueued: "Hedef kaydedildi; yürüyüş birazdan başlayacak.",
  /** Read with the labels region: how to move between the houses without a mouse. */
  labelsKeys:
    "Evler arasında gezinmek için sol ve sağ ok tuşlarını, ilk ve son ev için Home ve End tuşlarını kullanın. Enter karakteri eve yürütür, Esc yürüyüşü iptal eder.",
} as const;

/** The districts menu and labels (stage 12A, docs/adr/0019). */
export const DISTRICT_TEXT = {
  menuLabel: "Bölgeler",
  /** Names the list the menu opens. */
  listLabel: "Gidilecek bölgeler",
  labelsRegion: "Bölgelerin girişleri",
} as const;

/** Said once the character has arrived in a district (WCAG 4.1.3). */
export function districtArrivalText(label: string): string {
  return `${label} bölgesine varıldı.`;
}

/**
 * Accessible name of a button that walks the character to a district's gate and in: it starts with
 * the visible name (WCAG 2.5.3), like the house links.
 */
export function districtLinkLabel(label: string): string {
  return `${label}: karakteri bölgeye yürüt`;
}

/** Accessible name of a link that walks the character to a house and in. */
export function houseLinkLabel(label: string): string {
  return `${label} sayfası: karakteri evine yürüt ve gir`;
}

/** Accessible name of the "Ana Sayfa" link. */
export const HOME_LINK_LABEL = "Ana Sayfa: karakteri meydanın ortasına yürüt";
