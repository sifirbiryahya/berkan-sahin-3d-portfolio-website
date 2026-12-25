import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MUSIC, MUSIC_UNLOCK_EVENTS } from "@/config/audio";

import {
  createMusicController,
  type GestureTarget,
  type MusicElement,
  type MusicStatus,
} from "./musicController";

/** An audio element whose play() the test resolves or refuses. */
class FakeAudio implements MusicElement {
  src = "";
  loop = false;
  preload = "";
  volume = 1;
  paused = true;
  refuse = false;
  plays = 0;
  loads = 0;
  private errorListeners: (() => void)[] = [];

  play(): Promise<void> {
    this.plays += 1;
    if (this.refuse) return Promise.reject(new DOMException("no gesture", "NotAllowedError"));
    this.paused = false;
    return Promise.resolve();
  }

  pause(): void {
    this.paused = true;
  }

  addEventListener(_type: "error", listener: () => void): void {
    this.errorListeners.push(listener);
  }

  removeAttribute(name: "src"): void {
    if (name === "src") this.src = "";
  }

  load(): void {
    this.loads += 1;
  }

  fail(): void {
    for (const listener of this.errorListeners) listener();
  }
}

/** The document's gestures: the test fires them. */
function fakeGestures() {
  const listeners = new Map<string, Set<(event?: Event) => void>>();
  const target: GestureTarget = {
    addEventListener: (type, listener) => {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener: (type, listener) => listeners.get(type)?.delete(listener),
  };
  const fire = (type: string, event?: Event) => {
    for (const listener of [...(listeners.get(type) ?? [])]) listener(event);
  };
  const count = () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0);
  return { target, fire, count };
}

const ON = { playing: true, volume: 0.4 };
const OFF = { playing: false, volume: 0.4 };

async function settle(ms = 0): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}

let audio: FakeAudio;
let created: number;
let gestures: ReturnType<typeof fakeGestures>;

let statuses: MusicStatus[];
/** What the browser says of the visitor's activation (undefined: it cannot say). */
let active: boolean | undefined;

function controller(ignoreGesture?: (event: Event | undefined) => boolean) {
  return createMusicController({
    ...(ignoreGesture === undefined ? {} : { ignoreGesture }),
    createAudio: () => {
      created += 1;
      return audio;
    },
    gestures: gestures.target,
    hasBeenActive: () => active,
    onStatus: (status) => statuses.push(status),
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  audio = new FakeAudio();
  created = 0;
  gestures = fakeGestures();
  statuses = [];
  active = true;
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createMusicController", () => {
  it("does not start on the gesture that turns the music off (nothing is downloaded)", async () => {
    active = false;
    const onSwitch = new Event("pointerdown");
    const music = controller((event) => event === onSwitch);
    music.update(ON);

    active = true;
    gestures.fire("pointerdown", onSwitch);
    await settle();
    expect(created).toBe(0);
    music.update(OFF);

    expect(created).toBe(0);
    expect(gestures.count()).toBe(0);
  });

  it("still counts that gesture: turning the music on again starts it", async () => {
    active = undefined;
    const onSwitch = new Event("click");
    const music = controller((event) => event === onSwitch);
    music.update(ON);
    gestures.fire("click", onSwitch);
    music.update(OFF);

    music.update(ON);
    await settle();

    expect(created).toBe(1);
  });

  it("makes no audio (downloads nothing) until the music has to play", () => {
    const music = controller();
    music.update(OFF);

    expect(created).toBe(0);
  });

  it("makes no audio before the visitor has activated the page, then starts", async () => {
    active = false;
    const music = controller();
    music.update(ON);
    await settle();
    expect(created).toBe(0);
    expect(gestures.count()).toBe(MUSIC_UNLOCK_EVENTS.length);

    // A finger going down, or Escape, does not activate the page: nothing is fetched yet.
    gestures.fire("pointerdown");
    gestures.fire("keydown");
    expect(created).toBe(0);
    expect(gestures.count()).toBe(MUSIC_UNLOCK_EVENTS.length);

    active = true;
    gestures.fire("pointerup");
    await settle(MUSIC.fadeInMs);
    expect(created).toBe(1);
    expect(audio.plays).toBe(1);
    expect(audio.paused).toBe(false);
    expect(gestures.count()).toBe(0);
  });

  it("waits for a gesture where the browser cannot say whether there was one", async () => {
    active = undefined;
    const music = controller();
    music.update(ON);
    await settle();
    expect(created).toBe(0);

    gestures.fire("keydown");
    await settle();
    expect(created).toBe(1);
    expect(audio.paused).toBe(false);
  });

  it("fetches nothing when the music is turned off before the first gesture", async () => {
    active = false;
    const music = controller();
    music.update(ON);
    music.update(OFF);
    active = true;
    gestures.fire("click");
    await settle();

    expect(created).toBe(0);
    expect(gestures.count()).toBe(0);
  });

  it("plays the site's track on a loop and fades in to the chosen volume", async () => {
    const music = controller();
    music.update(ON);
    await settle();

    expect(audio.src).toBe(MUSIC.src);
    expect(audio.loop).toBe(true);
    expect(audio.paused).toBe(false);
    expect(audio.volume).toBeLessThan(ON.volume);

    await settle(MUSIC.fadeInMs);
    expect(audio.volume).toBeCloseTo(ON.volume);
  });

  it("waits for the visitor's first gesture when the browser refuses sound", async () => {
    audio.refuse = true;
    const music = controller();
    music.update(ON);
    await settle();
    expect(audio.paused).toBe(true);
    expect(gestures.count()).toBe(MUSIC_UNLOCK_EVENTS.length);

    audio.refuse = false;
    gestures.fire("pointerdown");
    await settle(MUSIC.fadeInMs);

    expect(audio.paused).toBe(false);
    expect(audio.volume).toBeCloseTo(ON.volume);
    // It listened once: the gesture listeners are gone.
    expect(gestures.count()).toBe(0);
  });

  it("fades out and pauses when turned off, and follows the volume at once while playing", async () => {
    const music = controller();
    music.update(ON);
    await settle(MUSIC.fadeInMs);

    music.update({ playing: true, volume: 0.8 });
    expect(audio.volume).toBeCloseTo(0.8);

    music.update(OFF);
    expect(audio.paused).toBe(false);
    await settle(MUSIC.fadeOutMs);
    expect(audio.paused).toBe(true);
    expect(audio.volume).toBe(0);
  });

  it("stops waiting for a gesture when it is turned off before one comes", async () => {
    audio.refuse = true;
    const music = controller();
    music.update(ON);
    await settle();

    music.update(OFF);
    expect(gestures.count()).toBe(0);
  });

  it("waits for no gesture when a refused start was turned off meanwhile", async () => {
    audio.refuse = true;
    const music = controller();
    music.update(ON);
    music.update(OFF);
    await settle();

    expect(gestures.count()).toBe(0);
  });

  it("plays at the device's volume, without fades, where the element ignores volume (iOS)", async () => {
    Object.defineProperty(audio, "volume", { get: () => 1, set: () => undefined });
    const music = controller();
    music.update(ON);
    await settle();

    expect(statuses.at(-1)).toEqual({ unavailable: false, fixedVolume: true });
    expect(audio.paused).toBe(false);
    music.update(OFF);
    await settle();
    expect(audio.paused).toBe(true);
  });

  it("stays silent, without retrying, when the file cannot be played", async () => {
    audio.refuse = true;
    const music = controller();
    music.update(ON);
    await settle();
    audio.fail();

    expect(statuses.at(-1)).toEqual({ unavailable: true, fixedVolume: false });
    expect(gestures.count()).toBe(0);
    music.update(OFF);
    music.update(ON);
    await settle();
    expect(audio.plays).toBe(1);
  });

  it("lets the audio go when disposed", async () => {
    const music = controller();
    music.update(ON);
    await settle(MUSIC.fadeInMs);

    music.dispose();
    expect(audio.paused).toBe(true);
    // What it buffered is let go.
    expect(audio.src).toBe("");
    expect(audio.loads).toBe(1);
    music.update(ON);
    await settle();
    expect(audio.paused).toBe(true);
  });
});
