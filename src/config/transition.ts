/**
 * The door transition between the 3D square and an interior page (docs/adr/0010): every duration,
 * curve and colour of the entry and exit sequences. Times are milliseconds on the wall clock
 * (`performance.now()`), counted from the origin named in each comment. Plain data, no three types.
 */

import { HOUSE } from "./builders";

/** Names of the easing curves implemented in `src/store/sequence.ts`. */
export type EaseName = "linear" | "easeInOutSine" | "easeInOutCubic" | "easeOutCubic";

export const TRANSITION = {
  /** A timed event may arrive this much before its due time (timers can fire a hair early). */
  dueToleranceMs: 4,

  /**
   * Entry. Origin: the moment the door is open and the character stands in front of it. The
   * camera dollies towards the door while the character walks in; the warm light fades up and,
   * once it is fully opaque (`commitMs`, never earlier than `veilStartMs + veilMs`), the route is
   * pushed. After the interior mounted the light fades away again over `revealMs`.
   */
  enter: {
    // A sine ease: the camera covers 15 to 40 m, a cubic ease would whip it past at 3x average.
    dollyMs: 1000,
    dollyEase: "easeInOutSine",
    veilStartMs: 500,
    veilMs: 500,
    veilEase: "easeInOutSine",
    commitMs: 1000,
    revealMs: 450,
  },

  /**
   * Exit. Origin of the cover: the click on "Meydana Dön". The light covers the interior over
   * `coverMs`, then "/" is pushed. The reveal starts when the scene is rendering again: the light
   * lifts over `revealMs`, the character comes out of the doorway after `doorGateMs`, the camera
   * pulls back (`pullBackMs`). `doneMs` is the earliest end of the sequence (the character must
   * also have stopped walking: its walk takes as long as the follower needs for 2.5 m, about 0.9 s,
   * so `doorGateMs` plus the walk fits in `doneMs`). The door is already open when the veil lifts.
   *
   * Closing the door: once the character stopped in front of the house it turns to the open leaf
   * (`turnToDoorMs` is the least time the turn gets, wall clock; the push also waits until the turn
   * has really finished), pushes it shut (`closeDoorMs`: the gesture, the door swings shut from its
   * `pushAt` fraction on) and only then is the exit done; it turns back to the plaza after.
   * `doneMs` stays the earliest end: the sequence ends at the later of the two.
   *
   * The light stops taking clicks once it has lifted below `veil.releaseOpacity`, long before the
   * door is shut. The character cannot walk until the end (the machine is "exiting" until then),
   * but a walk asked for in that tail is not lost: the machine queues it (`queued`, the last request
   * wins, Esc drops it) and starts it the moment the exit ends (docs/adr/0010). The visitor can also
   * look around, scroll the page and use the keyboard while the character finishes.
   */
  exit: {
    coverMs: 450,
    coverEase: "easeInOutSine",
    revealMs: 500,
    revealEase: "easeInOutSine",
    doorGateMs: 150,
    pullBackMs: 1000,
    pullBackEase: "easeInOutSine",
    doneMs: 1500,
    turnToDoorMs: 300,
    closeDoorMs: 600,
  },

  /** `prefers-reduced-motion`: no dolly, no walking, only a short crossfade through the light. */
  reduced: {
    veilMs: 150,
  },

  /** A pushed route that has not arrived after this long is given up (back pressed, slow network). */
  watchdogMs: 9000,
  /** After a hidden tab becomes visible again the watchdog gets this long before it may give up. */
  watchdogResumeGraceMs: 2500,
  /**
   * The interior reports its first paint (two animation frames after it mounted); if it never does,
   * the light is released this long after the push anyway.
   */
  paintFallbackMs: 1500,
  /** A timed event that was refused is asked for again after this long. */
  retryMs: 16,
  /** On a slow network the light shows a small progress mark after this long. */
  spinnerAfterMs: 1500,

  /** The warm light that covers the screen (centre to edge). */
  veil: {
    centerColor: "#ffe3a3",
    midColor: "#ffb347",
    edgeColor: "#c8741a",
    /** Where the light is brightest, and how far out the middle colour reaches (percent). */
    focusXPercent: 50,
    focusYPercent: 55,
    midStopPercent: 55,
    /**
     * Once a revealing light is below this opacity (0..1) the scene is plainly visible and the light
     * no longer takes pointer events. While it rises, and while it is opaque, it always does.
     */
    releaseOpacity: 0.25,
  },

  /**
   * The dolly: the camera ends this far in front of the door, at eye height, looking at the middle
   * of the door.
   */
  dolly: {
    standoffM: 1.7,
    eyeHeightM: 1.6,
    /** The middle of the door leaf. */
    lookHeightM: HOUSE.door.height / 2,
    /**
     * The camera swings in along a curve whose last stretch runs straight out of the door: the
     * control point lies this far in front of the door, this high, so the camera never cuts across
     * the house on its way to a door that faces sideways. The height also lifts the camera over
     * the fountain, which stands on the axis of the "about" door (a lower bend would pass within the
     * near plane of its pillar when zoomed in).
     */
    approachM: 7,
    controlHeightM: 7,
  },

  /**
   * The doorway: the character goes in and comes out through the door. The wall has no opening,
   * so "inside" is a point this far behind the door plane, hidden by the wall and the warm light.
   */
  doorway: {
    insetM: 0.35,
  },

  /** Frames that must have really rendered before the revealed square is announced as ready. */
  readyFrames: 2,
} as const;

/** Turkish strings of the transition (screen-reader announcements and the cancel button). */
export const TRANSITION_TEXT = {
  cancel: "Vazgeç",
  cancelHint: "Esc",
  entering: "Eve giriliyor.",
  exiting: "Meydana dönülüyor.",
  arrived: "Sayfa açıldı.",
  backOnSquare: "Meydandasınız.",
  loading: "Yükleniyor",
} as const;
