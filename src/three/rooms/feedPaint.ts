import type { Texture } from "three";

import { ROOM_FEED } from "@/config/roomScreen";

import type { FeedImage, FeedLayout, FeedPlay } from "./feedLayout";
import { drawText, fadeEdges, type ScreenFonts } from "./screenPaint";

/** A cover that has loaded, by its path. */
export type FeedCovers = ReadonlyMap<string, CanvasImageSource & { width: number; height: number }>;

const HALF = 2;
/** The play triangle: its width as a share of the disc's radius, its nudge right, its half height. */
const PLAY_ICON_SHARE = 0.9;
const PLAY_ICON_SHIFT = 0.12;
const PLAY_ICON_HALF_HEIGHT = 0.58;
/** Both side margins of the column. */
const BOTH_SIDES = 2;

/** Draws a cover over its box, cropped to fill it (the covers are 16:9 already, as the box). */
function drawCover(
  context: CanvasRenderingContext2D,
  op: FeedImage,
  covers: FeedCovers,
  dy: number,
): void {
  const picture = covers.get(op.src);
  if (picture === undefined || picture.width === 0 || picture.height === 0) {
    context.fillStyle = op.placeholder;
    context.fillRect(op.x, op.y + dy, op.width, op.height);
    return;
  }
  const scale = Math.max(op.width / picture.width, op.height / picture.height);
  const sw = op.width / scale;
  const sh = op.height / scale;
  const sx = (picture.width - sw) / HALF;
  const sy = (picture.height - sh) / HALF;
  context.drawImage(picture, sx, sy, sw, sh, op.x, op.y + dy, op.width, op.height);
}

/** The play sign of a video post: a dark disc and a light triangle pointing right. */
function drawPlay(context: CanvasRenderingContext2D, op: FeedPlay, dy: number): void {
  const cy = op.cy + dy;
  context.fillStyle = op.color;
  context.beginPath();
  context.arc(op.cx, cy, op.radius, 0, Math.PI * HALF);
  context.fill();
  // The triangle sits a little right of the centre, where the eye expects it.
  const size = op.radius * PLAY_ICON_SHARE;
  const shift = size * PLAY_ICON_SHIFT;
  context.fillStyle = op.iconColor;
  context.beginPath();
  context.moveTo(op.cx - size / HALF + shift, cy - size * PLAY_ICON_HALF_HEIGHT);
  context.lineTo(op.cx + size / HALF + shift, cy);
  context.lineTo(op.cx - size / HALF + shift, cy + size * PLAY_ICON_HALF_HEIGHT);
  context.closePath();
  context.fill();
}

/**
 * Draws the window of the feed that is on the wall (docs/adr/0015): the column scrolled up by
 * `offsetPx`, only what falls in the canvas, the selected post framed, and (where the layout asks for
 * it) the edges faded. The only code of the feed that touches a canvas; called when
 * the scroll, the selection or a cover changes, never for nothing.
 */
export function paintFeed(
  context: CanvasRenderingContext2D,
  layout: FeedLayout,
  offsetPx: number,
  selected: number,
  covers: FeedCovers,
  fonts: ScreenFonts,
): void {
  const { width, height } = context.canvas;
  const { colors } = ROOM_FEED;
  // The column was laid out at this canvas' width; it only moves up.
  const dy = -offsetPx;
  context.clearRect(0, 0, width, height);
  context.fillStyle = colors.background;
  context.fillRect(0, 0, width, height);
  context.textBaseline = "alphabetic";
  for (const op of layout.ops) {
    // Text ops are placed by their baseline: a line a size above it may still show.
    const top = op.kind === "text" ? op.y - op.size : op.kind === "play" ? op.cy - op.radius : op.y;
    const bottom =
      op.kind === "text"
        ? op.y + op.size
        : op.kind === "play"
          ? op.cy + op.radius
          : op.y + op.height;
    if (bottom + dy < 0 || top + dy > height) continue;
    if (op.kind === "rect") {
      context.fillStyle = op.color;
      context.fillRect(op.x, op.y + dy, op.width, op.height);
    } else if (op.kind === "image") {
      drawCover(context, op, covers, dy);
    } else if (op.kind === "play") {
      drawPlay(context, op, dy);
    } else {
      drawText(context, op, fonts, dy);
    }
  }
  const box = layout.boxes[selected];
  if (box !== undefined) {
    const line = width * ROOM_FEED.layout.highlightWidth;
    const left = width * ROOM_FEED.layout.marginX;
    context.strokeStyle = colors.highlight;
    context.lineWidth = line;
    context.strokeRect(
      left - line / HALF,
      box.top + dy - line / HALF,
      width - left * BOTH_SIDES + line,
      box.bottom - box.top + line,
    );
  }
  const fade = width * ROOM_FEED.layout.edgeFade;
  if (fade > 0) fadeEdges(context, { kind: "fade", width: fade });
}

/** Draws the feed's window (`paintFeed`) and hands the new picture to the GPU. */
export function repaintFeedTexture(
  texture: Texture,
  context: CanvasRenderingContext2D,
  layout: FeedLayout,
  offsetPx: number,
  selected: number,
  covers: FeedCovers,
  fonts: ScreenFonts,
): void {
  paintFeed(context, layout, offsetPx, selected, covers, fonts);
  texture.needsUpdate = true;
}
