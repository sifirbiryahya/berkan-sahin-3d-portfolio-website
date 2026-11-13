import { MUSIC, MUSIC_UNLOCK_EVENTS } from "@/config/audio";

/** The part of an `HTMLAudioElement` the controller uses (tests pass a fake). */
export interface MusicElement {
  src: string;
  loop: boolean;
  preload: string;
  volume: number;
  readonly paused: boolean;
  play: () => Promise<void>;
  pause: () => void;
  /** `error`: the file is missing or cannot be played. */
  addEventListener: (type: "error", listener: () => void) => void;
  /** Letting the file go: the source is dropped and the element reset (frees what it buffered). */
  removeAttribute: (name: "src") => void;
  load: () => void;
}

/** What the controls must know about the music: it cannot play here, or its volume is fixed. */
export interface MusicStatus {
  /** The file is missing or cannot be played: the site is silent, the controls say nothing. */
  unavailable: boolean;
  /** The device sets the volume itself (iOS ignores `volume`): no slider, no fades. */
  fixedVolume: boolean;
}

/** Where the controller listens for the visitor's first gesture (the document). */
export interface GestureTarget {
  addEventListener: (type: string, listener: () => void, options?: AddEventListenerOptions) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

export interface MusicWish {
  /** The music should be heard: the setting is on, nothing ducks it, the tab is visible. */
  playing: boolean;
  /** 0 to 1. */
  volume: number;
}

export interface MusicControllerOptions {
  createAudio: () => MusicElement;
  gestures: GestureTarget;
  /** Told when the status changes (the controls hide or rest). */
  onStatus?: (status: MusicStatus) => void;
}

/** A volume the element is asked to take to find out whether it takes one at all. */
const PROBE_VOLUME = 0.5;

export interface MusicController {
  /** Applies what should be heard now; safe to call as often as anything changes. */
  update: (wish: MusicWish) => void;
  /** Stops and lets the audio go. */
  dispose: () => void;
}

/**
 * The background music (docs/adr/0018), kept apart from React so it can be tested. The audio is
 * made only when it first has to play (nothing is downloaded before that), comes in with a fade
 * and leaves with a quicker one. Browsers refuse sound before the visitor has touched the page
 * (their autoplay rule): a refused start waits for the first press of a key, a click or a tap and
 * tries again then.
 */
export function createMusicController({
  createAudio,
  gestures,
  onStatus,
}: MusicControllerOptions): MusicController {
  const { fadeStepMs } = MUSIC;
  let audio: MusicElement | null = null;
  let wish: MusicWish = { playing: false, volume: 0 };
  let fade: ReturnType<typeof setInterval> | null = null;
  let waitingForGesture = false;
  let disposed = false;
  /** The file cannot be played (missing, unsupported): the site stays silent, without retrying. */
  let failed = false;
  /** The element ignores `volume` (iOS): it plays at the device's volume, without fades. */
  let fixedVolume = false;
  const report = () => onStatus?.({ unavailable: failed, fixedVolume });

  const stopFade = () => {
    if (fade !== null) clearInterval(fade);
    fade = null;
  };

  /** Moves the volume to `to` over `ms`, then calls `done`. */
  const fadeTo = (element: MusicElement, to: number, ms: number, done?: () => void) => {
    stopFade();
    if (fixedVolume) {
      done?.();
      return;
    }
    const from = element.volume;
    const steps = Math.max(1, Math.round(ms / fadeStepMs));
    let step = 0;
    fade = setInterval(() => {
      step += 1;
      element.volume = from + ((to - from) * step) / steps;
      if (step < steps) return;
      stopFade();
      element.volume = to;
      done?.();
    }, fadeStepMs);
  };

  const onGesture = () => {
    stopWaiting();
    start();
  };
  const stopWaiting = () => {
    if (!waitingForGesture) return;
    waitingForGesture = false;
    for (const type of MUSIC_UNLOCK_EVENTS) gestures.removeEventListener(type, onGesture);
  };
  const waitForGesture = () => {
    if (waitingForGesture) return;
    waitingForGesture = true;
    for (const type of MUSIC_UNLOCK_EVENTS)
      gestures.addEventListener(type, onGesture, { passive: true });
  };

  const start = () => {
    if (disposed || failed || !wish.playing) return;
    if (audio === null) {
      audio = createAudio();
      audio.addEventListener("error", () => {
        failed = true;
        stopWaiting();
        report();
      });
      audio.volume = PROBE_VOLUME;
      fixedVolume = audio.volume !== PROBE_VOLUME;
      if (fixedVolume) report();
      audio.loop = MUSIC.loop;
      audio.preload = "none";
      audio.src = MUSIC.src;
    }
    const element = audio;
    // A start after a fade-out (or the very first) comes in from silence.
    if (element.paused) element.volume = 0;
    element.play().then(
      () => {
        if (disposed || !wish.playing) return;
        fadeTo(element, wish.volume, MUSIC.fadeInMs);
      },
      () => {
        // Refused (no gesture yet): try again on the visitor's next gesture. A start cut short
        // because the music was turned off (or let go) meanwhile waits for nothing.
        if (disposed || failed || !wish.playing) return;
        waitForGesture();
      },
    );
  };

  return {
    update: (next) => {
      const was = wish;
      wish = next;
      if (disposed) return;
      if (!next.playing) {
        stopWaiting();
        const element = audio;
        if (element === null || element.paused) return;
        fadeTo(element, 0, MUSIC.fadeOutMs, () => {
          if (!wish.playing) element.pause();
        });
        return;
      }
      if (!was.playing || audio === null || audio.paused) {
        start();
        return;
      }
      // Already playing: only the volume changed (follow it at once, a slider must feel direct).
      if (next.volume !== was.volume) {
        stopFade();
        audio.volume = next.volume;
      }
    },
    dispose: () => {
      disposed = true;
      stopFade();
      stopWaiting();
      if (audio !== null) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }
      audio = null;
    },
  };
}
