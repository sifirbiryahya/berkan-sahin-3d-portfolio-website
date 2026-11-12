import type { Texture } from "three";

import { ROOM_FEED } from "@/config/roomScreen";

import type { FeedImage, FeedLayout } from "./feedLayout";
import { drawText, fadeEdges, type ScreenFonts } from "./screenPaint";

/** A cover that has loaded, by its path. */
export type FeedCovers = ReadonlyMap<string, CanvasImageSource & { width: number; height: number }>;

const HALF = 2;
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

/**
 * Draws the window of the feed that is on the wall (docs/adr/0015): the column scrolled up by
 * `offsetPx`, only what falls in the canvas, the selected post framed in gold, and the edges faded
 * into the wall like projected light. The only code of the feed that touches a canvas; called when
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
    const top = op.kind === "text" ? op.y - op.size : op.y;
    const bottom = op.kind === "text" ? op.y + op.size : op.y + op.height;
    if (bottom + dy < 0 || top + dy > height) continue;
    if (op.kind === "rect") {
      context.fillStyle = op.color;
      context.fillRect(op.x, op.y + dy, op.width, op.height);
    } else if (op.kind === "image") {
      drawCover(context, op, covers, dy);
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
  fadeEdges(context, { kind: "fade", width: width * ROOM_FEED.layout.edgeFade });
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
