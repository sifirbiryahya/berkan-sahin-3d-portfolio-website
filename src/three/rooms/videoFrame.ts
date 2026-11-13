import { ROOM_FEED } from "@/config/roomScreen";

/** A frame taken from a video: a canvas the feed draws like a cover picture. */
export type VideoFrame = HTMLCanvasElement;

export interface VideoFrameRequest {
  /** The frame, or null when the video could not give it (an error, too slow). */
  frame: Promise<VideoFrame | null>;
  /** Stops waiting and lets the video go (the feed is gone). */
  cancel: () => void;
}

export interface VideoFrameOptions {
  atS?: number;
  timeoutMs?: number;
  maxWidth?: number;
  /** Makes the elements (tests pass fakes). */
  createVideo?: () => HTMLVideoElement;
  createCanvas?: () => HTMLCanvasElement;
}

/**
 * The cover of a video post that has none (docs/adr/0018): the video is loaded silently, sent to
 * its frame at `atS` and that frame is copied onto a canvas. The video element is let go as soon as
 * the frame is taken, it fails, it takes too long or the request is cancelled, so no decoder is
 * left running. The video is same-origin (under /videos/posts/), so the canvas is not tainted.
 */
export function captureVideoFrame(src: string, options: VideoFrameOptions = {}): VideoFrameRequest {
  const {
    atS = ROOM_FEED.video.firstFrameS,
    timeoutMs = ROOM_FEED.video.timeoutMs,
    maxWidth = ROOM_FEED.video.maxFrameWidth,
    createVideo = () => document.createElement("video"),
    createCanvas = () => document.createElement("canvas"),
  } = options;
  const video = createVideo();
  let settle: (frame: VideoFrame | null) => void = () => undefined;
  const frame = new Promise<VideoFrame | null>((resolve) => {
    settle = resolve;
  });
  let done = false;
  // Too slow: give up (finish is defined before this can fire).
  const timer = setTimeout(() => finish(null), timeoutMs);

  const finish = (result: VideoFrame | null) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    video.removeAttribute("src");
    video.load();
    settle(result);
  };

  video.muted = true;
  video.playsInline = true;
  video.preload = "metadata";
  video.addEventListener(
    "loadedmetadata",
    () => {
      if (done) return;
      // A video shorter than the wanted time gives its first frame.
      video.currentTime = Math.min(atS, Number.isFinite(video.duration) ? video.duration : atS);
    },
    { once: true },
  );
  video.addEventListener(
    "seeked",
    () => {
      if (done) return;
      const canvas = createCanvas();
      const scale = Math.min(1, maxWidth / Math.max(1, video.videoWidth));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext("2d");
      if (context === null || canvas.width === 0 || canvas.height === 0) {
        finish(null);
        return;
      }
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      finish(canvas);
    },
    { once: true },
  );
  video.addEventListener("error", () => finish(null), { once: true });
  video.src = src;

  return { frame, cancel: () => finish(null) };
}
