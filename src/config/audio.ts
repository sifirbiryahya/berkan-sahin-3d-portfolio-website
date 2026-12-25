/**
 * The site's background music (docs/adr/0018): which file, how loud by default, how it fades, and
 * every Turkish string of its controls. Plain data. The file is the owner's choice
 * (public/audio/LICENSES.md).
 */
export const MUSIC = {
  src: "/audio/song.mp3",
  loop: true,
  /** Volume is kept as a whole percentage (0–100); the default is quiet enough to talk over. */
  defaultVolume: 40,
  minVolume: 0,
  maxVolume: 100,
  /** One arrow-key press on the volume slider. */
  volumeStep: 5,
  /** The music comes in softly and leaves quickly (milliseconds). */
  fadeInMs: 1500,
  fadeOutMs: 400,
  /** One step of a fade. */
  fadeStepMs: 50,
} as const;

/**
 * The build had no music file (next.config.ts looks for it: the file is not in git while its
 * licence is not on record). The site is then silent from the start: no request that must fail, no
 * switch for music that is not there.
 */
export const MUSIC_MISSING = process.env.NEXT_PUBLIC_MUSIC_MISSING === "true";

/** The attribute of the quick music switch: a press on it does not start the music. */
export const MUSIC_SWITCH_ATTRIBUTE = "data-music-toggle";

/** The events after which a browser lets a page play sound (its autoplay rule). */
export const MUSIC_UNLOCK_EVENTS = [
  "pointerdown",
  "pointerup",
  "click",
  "keydown",
  "touchend",
] as const;

export const MUSIC_TEXT = {
  /** The quick toggle next to the settings button (its name says what a press does). */
  mute: "Müziği kapat",
  unmute: "Müziği aç",
  /** In the settings panel. */
  label: "Müzik",
  help: "Site açılınca arka planda müzik çalar. Tarayıcılar sesi ilk tıklamanızdan ya da tuşa basmanızdan sonra başlatır.",
  volume: "Müzik sesi",
  /** Where the device sets the volume itself (iOS): the slider gives way to this line. */
  fixedVolume: "Bu cihazda müziğin sesini cihazın ses düğmeleriyle ayarlayabilirsiniz.",
  /** The slider's value, read out ("%40"). */
  volumeText: (percent: number) => `%${percent}`,
} as const;
