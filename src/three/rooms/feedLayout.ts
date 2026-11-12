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
 * The feed on the wall of the posts room (docs/adr/0015) as a list of things to draw: pure, so it
 * is unit-tested without a canvas. The page's heading and subtitle on top, then every post under
 * the one before like a phone's feed: its cover, its title, its date and its excerpt on a card.
 *
 * The feed is laid out once, as one long column `width` pixels wide; the picture on the wall is a
 * window onto it that scrolls (`feedScroll`), and the painter draws what is in the window. Pixels
 * here are pixels of that column, y down from its top.
 */

/** A post's cover: drawn from its picture once that has loaded, a quiet block until then. */
export interface FeedImage {
  kind: "image";
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
  placeholder: string;
}

export type FeedOp = ScreenRect | ScreenText | FeedImage;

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

/** Lays the feed out in a column `width` pixels wide. */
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
  const textWidth = inner - pad * 2;
  const headingFont = font(layout.headingSize, "serif", WEIGHT_BOLD);
  const subtitleFont = font(layout.subtitleSize, "sans", WEIGHT_REGULAR);
  const titleFont = font(layout.titleSize, "serif", WEIGHT_BOLD);
  const dateFont = font(layout.dateSize, "sans", WEIGHT_REGULAR);
  const excerptFont = font(layout.excerptSize, "sans", WEIGHT_REGULAR);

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
    // The card goes under everything else of the post: its height is known at the end.
    const card: ScreenRect = {
      kind: "rect",
      x: left,
      y: top,
      width: inner,
      height: 0,
      color: colors.card,
    };
    ops.push(card);
    const coverHeight = inner / layout.coverAspect;
    ops.push({
      kind: "image",
      src: item.coverSrc,
      x: left,
      y: top,
      width: inner,
      height: coverHeight,
      placeholder: colors.coverPlaceholder,
    });
    if (item.placeholder) {
      // The same tag the page's card carries: a picture on a wall must say it too.
      const tagFont = font(layout.tag.size, "sans", WEIGHT_BOLD);
      const tagWidth = measure(UI_TEXT.placeholderBadge, tagFont) + px(layout.tag.padX) * 2;
      const tagHeight = tagFont.size + px(layout.tag.padY) * 2;
      const tagX = left + px(layout.tag.inset);
      const tagY = top + px(layout.tag.inset);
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
    let text = top + coverHeight + px(layout.textGap);
    const x = left + pad;
    text = pushLines(
      ops,
      clampLines(item.title, textWidth, titleFont, measure, layout.titleMaxLines),
      text,
      x,
      titleFont,
      colors.title,
      textWidth,
    );
    text += px(layout.lineGap);
    text = pushLines(ops, [item.date], text, x, dateFont, colors.date, textWidth);
    text += px(layout.lineGap);
    text = pushLines(
      ops,
      clampLines(item.excerpt, textWidth, excerptFont, measure, layout.excerptMaxLines),
      text,
      x,
      excerptFont,
      colors.excerpt,
      textWidth,
    );
    const bottom = text + pad;
    card.height = bottom - top;
    boxes.push({ slug: item.slug, title: item.title, top, bottom });
    y = bottom;
  });

  return { width, height: y + px(layout.bottomGap), ops, boxes };
}
