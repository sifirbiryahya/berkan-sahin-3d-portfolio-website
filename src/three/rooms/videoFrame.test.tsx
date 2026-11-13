import { afterEach, describe, expect, it, vi } from "vitest";

import { captureVideoFrame } from "./videoFrame";

const SRC = "/videos/posts/bir-gun.mp4";
const SIZE = { width: 640, height: 360 };

/** A video element that does nothing by itself: the test fires its events. */
function fakeVideo() {
  const video = document.createElement("video");
  Object.defineProperty(video, "duration", { value: 12, configurable: true });
  Object.defineProperty(video, "videoWidth", { value: SIZE.width, configurable: true });
  Object.defineProperty(video, "videoHeight", { value: SIZE.height, configurable: true });
  const load = vi.spyOn(video, "load").mockImplementation(() => undefined);
  return { video, load };
}

function fakeCanvas() {
  const canvas = document.createElement("canvas");
  const drawImage = vi.fn();
  // Only the one call the capture makes; the overloads of getContext do not matter here.
  vi.spyOn(canvas, "getContext").mockReturnValue({ drawImage } as never);
  return { canvas, drawImage };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("captureVideoFrame", () => {
  it("loads the video silently, seeks to the frame and copies it onto a canvas", async () => {
    const { video, load } = fakeVideo();
    const { canvas, drawImage } = fakeCanvas();
    const request = captureVideoFrame(SRC, {
      atS: 0.1,
      createVideo: () => video,
      createCanvas: () => canvas,
    });

    expect(video.muted).toBe(true);
    expect(video.getAttribute("src")).toBe(SRC);
    video.dispatchEvent(new Event("loadedmetadata"));
    expect(video.currentTime).toBeCloseTo(0.1);
    video.dispatchEvent(new Event("seeked"));

    await expect(request.frame).resolves.toBe(canvas);
    expect(canvas.width).toBe(SIZE.width);
    expect(canvas.height).toBe(SIZE.height);
    expect(drawImage).toHaveBeenCalledWith(video, 0, 0, SIZE.width, SIZE.height);
    // The video is let go once the frame is taken.
    expect(video.hasAttribute("src")).toBe(false);
    expect(load).toHaveBeenCalled();
  });

  it("keeps a large video's frame no wider than the cover needs", async () => {
    const { video } = fakeVideo();
    const { canvas } = fakeCanvas();
    const request = captureVideoFrame(SRC, {
      maxWidth: 320,
      createVideo: () => video,
      createCanvas: () => canvas,
    });
    video.dispatchEvent(new Event("loadedmetadata"));
    video.dispatchEvent(new Event("seeked"));

    await request.frame;
    expect([canvas.width, canvas.height]).toEqual([320, 180]);
  });

  it("gives nothing for a video that fails or takes too long, and lets it go", async () => {
    const broken = fakeVideo();
    const failed = captureVideoFrame(SRC, { createVideo: () => broken.video });
    broken.video.dispatchEvent(new Event("error"));
    await expect(failed.frame).resolves.toBeNull();

    vi.useFakeTimers();
    const slow = fakeVideo();
    const late = captureVideoFrame(SRC, { timeoutMs: 100, createVideo: () => slow.video });
    vi.advanceTimersByTime(100);
    await expect(late.frame).resolves.toBeNull();
    expect(slow.video.hasAttribute("src")).toBe(false);
  });

  it("stops when cancelled: a frame that arrives later is not taken", async () => {
    const { video } = fakeVideo();
    const { canvas, drawImage } = fakeCanvas();
    const request = captureVideoFrame(SRC, {
      createVideo: () => video,
      createCanvas: () => canvas,
    });

    request.cancel();
    video.dispatchEvent(new Event("loadedmetadata"));
    video.dispatchEvent(new Event("seeked"));

    await expect(request.frame).resolves.toBeNull();
    expect(drawImage).not.toHaveBeenCalled();
  });
});
