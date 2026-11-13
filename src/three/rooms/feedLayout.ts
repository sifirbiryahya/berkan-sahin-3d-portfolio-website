import { ROOM_FEED } from "@/config/roomScreen";
import { UI_TEXT } from "@/config/ui";
import type { FeedProjection } from "@/lib/projection";

import {
  wrapText,
  type MeasureText,
  type ScreenFont,
  type ScreenRect,
  type ScreenText,
} from "./screenLayout";

/**
 * The feed on the wall display of the posts room (docs/adr/0015, docs/adr/0018) as a list of things
 * to draw: pure, so it is unit-tested without a canvas. The page's heading and subtitle on top,
 * then every post under the one before like a social feed: a card most of the picture tall, its
 * cover filling the card's height on the left, its title, date and excerpt beside it.
 *
 * The feed is laid out once, as one long column `width` pixels wide; the picture on the wall is a
 * window onto it that scrolls (`feedScroll`), and the painter draws what is in the window. Pixels
 * here are pixels of that column, y down from its top.
 */

/**
 * A post's cover: drawn from its picture once that has loaded, a quiet block until then. A video
 * post without a cover is drawn from its video's first frame (`source: "video"`).
 */
export interface FeedImage {
  kind: "image";
  src: string;
  source: "image" | "video";
  x: number;
  y: number;
  width: number;
  height: number;
  placeholder: string;
}

/** The play sign on a video post's cover: a disc with a triangle in it. */
export interface FeedPlay {
  kind: "play";
  cx: number;
  cy: number;
  radius: number;
  color: string;
  iconColor: string;
}

export type FeedOp = ScreenRect | ScreenText | FeedImage | FeedPlay;

/** Where a post is in the column (its card), for selecting and clicking it. */
export interface FeedBox {
  slug: string;
  title: string;
  top: number;
  bottom: number;
}

export interface FeedLayout {
  width: number;
  /** The whole column, from the top of the heading to below the last post. */
  height: number;
  ops: FeedOp[];
  boxes: FeedBox[];
}

const WEIGHT_BOLD = 600;
const WEIGHT_REGULAR = 400;
/** A capital-height share of the font size: the tag's text sits optically centred on this baseline. */
const TAG_BASELINE = 0.82;

/**
 * At most `maxLines` lines of `text`; when it is longer, the last one ends with an ellipsis (and
 * gives up words until that fits).
 */
export function clampLines(
  text: string,
  maxWidth: number,
  font: ScreenFont,
  measure: MeasureText,
  maxLines: number,
  ellipsis: string = ROOM_FEED.layout.ellipsis,
): string[] {
  if (maxLines <= 0) return [];
  const lines = wrapText(text, maxWidth, font, measure);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = `${kept[maxLines - 1] ?? ""}${ellipsis}`;
  while (measure(last, font) > maxWidth && last.includes(" ")) {
    last = `${last.slice(0, last.lastIndexOf(" "))}${ellipsis}`;
  }
  kept[maxLines - 1] = last;
  return kept;
}

function textOp(
  text: string,
  x: number,
  y: number,
  font: ScreenFont,
  color: string,
  maxWidth: number,
): ScreenText {
  return {
    kind: "text",
    text,
    x,
    y,
    align: "left",
    family: font.family,
    weight: font.weight,
    size: font.size,
    minSize: font.size * ROOM_FEED.layout.minShrink,
    maxWidth,
    color,
  };
}

/** Lines of one font under each other from `top` (baselines a size below each line's top). */
function pushLines(
  ops: FeedOp[],
  lines: readonly string[],
  top: number,
  x: number,
  font: ScreenFont,
  color: string,
  maxWidth: number,
): number {
  const step = font.size * ROOM_FEED.layout.lineHeight;
  lines.forEach((line, index) => {
    ops.push(textOp(line, x, top + index * step + font.size, font, color, maxWidth));
  });
  return top + lines.length * step;
}

/** The "Yer tutucu" tag in the top left corner of a sample post's cover. */
function pushTag(
  ops: FeedOp[],
  coverX: number,
  coverY: number,
  px: (share: number) => number,
  measure: MeasureText,
): void {
  const { layout, colors } = ROOM_FEED;
  const tagFont: ScreenFont = { family: "sans", weight: WEIGHT_BOLD, size: px(layout.tag.size) };
  const tagWidth = measure(UI_TEXT.placeholderBadge, tagFont) + px(layout.tag.padX) * 2;
  const tagHeight = tagFont.size + px(layout.tag.padY) * 2;
  const tagX = coverX + px(layout.tag.inset);
  const tagY = coverY + px(layout.tag.inset);
  ops.push({
    kind: "rect",
    x: tagX,
    y: tagY,
    width: tagWidth,
    height: tagHeight,
    color: colors.tag,
  });
  ops.push(
    textOp(
      UI_TEXT.placeholderBadge,
      tagX + px(layout.tag.padX),
      tagY + px(layout.tag.padY) + tagFont.size * TAG_BASELINE,
      tagFont,
      colors.tagText,
      tagWidth,
    ),
  );
}

/** Lays the feed out in a column `width` pixels wide (the picture's width). */
export function layoutFeed(feed: FeedProjection, width: number, measure: MeasureText): FeedLayout {
  const { layout, colors } = ROOM_FEED;
  const px = (share: number) => width * share;
  const font = (share: number, family: ScreenFont["family"], weight: number): ScreenFont => ({
    family,
    weight,
    size: px(share),
  });
  const left = px(layout.marginX);
  const inner = width - left * 2;
  const pad = px(layout.padding);
  const headingFont = font(layout.headingSize, "serif", WEIGHT_BOLD);
  const subtitleFont = font(layout.subtitleSize, "sans", WEIGHT_REGULAR);
  const titleFont = font(layout.titleSize, "serif", WEIGHT_BOLD);
  const dateFont = font(layout.dateSize, "sans", WEIGHT_REGULAR);
  const excerptFont = font(layout.excerptSize, "sans", WEIGHT_REGULAR);
  // A card is a share of the picture's height; the cover fills it less the padding.
  const cardHeight = (width / ROOM_FEED.aspect) * layout.cardShare;
  const coverHeight = cardHeight - pad * 2;
  const coverWidth = coverHeight * layout.coverAspect;
  const textX = left + pad + coverWidth + px(layout.columnGap);
  const textWidth = left + inner - pad - textX;

  const ops: FeedOp[] = [];
  const boxes: FeedBox[] = [];
  let y = px(layout.headingTop);
  y = pushLines(
    ops,
    wrapText(feed.heading, inner, headingFont, measure),
    y,
    left,
    headingFont,
    colors.heading,
    inner,
  );
  y += px(layout.subtitleGap);
  y = pushLines(
    ops,
    wrapText(feed.subtitle, inner, subtitleFont, measure),
    y,
    left,
    subtitleFont,
    colors.subtitle,
    inner,
  );
  y += px(layout.headerGap);

  feed.items.forEach((item, index) => {
    if (index > 0) y += px(layout.itemGap);
    const top = y;
    const bottom = top + cardHeight;
    ops.push({
      kind: "rect",
      x: left,
      y: top,
      width: inner,
      height: cardHeight,
      color: colors.card,
    });
    const coverX = left + pad;
    const coverY = top + pad;
    // The chosen cover; for a video without one, its first frame; a quiet block without either.
    const src = item.coverSrc ?? item.videoSrc;
    if (src === null) {
      ops.push({
        kind: "rect",
        x: coverX,
        y: coverY,
        width: coverWidth,
        height: coverHeight,
        color: colors.coverPlaceholder,
      });
    } else {
      ops.push({
        kind: "image",
        src,
        source: item.coverSrc === null ? "video" : "image",
        x: coverX,
        y: coverY,
        width: coverWidth,
        height: coverHeight,
        placeholder: colors.coverPlaceholder,
      });
    }
    // A video post says so on its cover, like a feed's reel.
    if (item.videoSrc !== null) {
      ops.push({
        kind: "play",
        cx: coverX + coverWidth / 2,
        cy: coverY + coverHeight / 2,
        radius: px(layout.play.radius),
        color: colors.play,
        iconColor: colors.playIcon,
      });
    }
    // The same tag the page's card carries: a picture on a wall must say it too.
    if (item.placeholder) pushTag(ops, coverX, coverY, px, measure);

    let text = coverY + px(layout.textTop);
    text = pushLines(
      ops,
      clampLines(item.title, textWidth, titleFont, measure, layout.titleMaxLines),
      text,
      textX,
      titleFont,
      colors.title,
      textWidth,
    );
    text += px(layout.lineGap);
    text = pushLines(ops, [item.date], text, textX, dateFont, colors.date, textWidth);
    text += px(layout.lineGap);
    // As many excerpt lines as the card still holds, up to the most a post shows.
    const step = excerptFont.size * layout.lineHeight;
    const room = Math.max(0, Math.floor((bottom - pad - text) / step));
    pushLines(
      ops,
      clampLines(
        item.excerpt,
        textWidth,
        excerptFont,
        measure,
        Math.min(layout.excerptMaxLines, room),
      ),
      text,
      textX,
      excerptFont,
      colors.excerpt,
      textWidth,
    );
    boxes.push({ slug: item.slug, title: item.title, top, bottom });
    y = bottom;
  });

  return { width, height: y + px(layout.bottomGap), ops, boxes };
}
