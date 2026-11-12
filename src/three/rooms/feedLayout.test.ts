import { describe, expect, it } from "vitest";

import { ROOM_FEED } from "@/config/roomScreen";
import { UI_TEXT } from "@/config/ui";
import { contrastRatio, parseHex } from "@/lib/contrast";
import type { FeedProjection } from "@/lib/projection";

import { clampLines, layoutFeed, type FeedImage } from "./feedLayout";
import type { MeasureText, ScreenRect, ScreenText } from "./screenLayout";

const CHAR_WIDTH = 0.56;
const measure: MeasureText = (text, font) => text.length * font.size * CHAR_WIDTH;
const AA_TEXT = 4.5;
const WIDTH = ROOM_FEED.textureWidth.high;

const LONG = "çok uzun bir özet metni ki satırlara sığmasın ve kesilmesi gereksin ".repeat(8);

const feed: FeedProjection = {
  heading: "Paylaşımlar",
  subtitle: "Düşüncelerim",
  items: ["bir", "iki", "uc"].map((slug, index) => ({
    slug,
    title: `Yazı ${index + 1}`,
    date: "8 Nisan 2025",
    excerpt: index === 1 ? LONG : "Kısa özet.",
    coverSrc: `/images/posts/${slug}.jpg`,
    placeholder: index === 0,
  })),
};

describe("clampLines", () => {
  const font = { family: "sans" as const, weight: 400, size: 10 };

  it("keeps a text that fits", () => {
    expect(clampLines("kısa", 100, font, measure, 2)).toEqual(["kısa"]);
  });

  it("cuts a long text to its lines and ends it with an ellipsis that fits", () => {
    const lines = clampLines(LONG, 120, font, measure, 3);

    expect(lines).toHaveLength(3);
    expect(lines[2]?.endsWith(ROOM_FEED.layout.ellipsis)).toBe(true);
    for (const line of lines) expect(measure(line, font)).toBeLessThanOrEqual(120);
  });
});

describe("layoutFeed", () => {
  const layout = layoutFeed(feed, WIDTH, measure);
  const texts = layout.ops.filter((op): op is ScreenText => op.kind === "text");
  const images = layout.ops.filter((op): op is FeedImage => op.kind === "image");

  it("puts the posts under each other, in order, each with its cover on top", () => {
    expect(layout.boxes.map((box) => box.slug)).toEqual(["bir", "iki", "uc"]);
    layout.boxes.forEach((box, index) => {
      const next = layout.boxes[index + 1];
      expect(box.bottom).toBeGreaterThan(box.top);
      if (next !== undefined) expect(next.top).toBeGreaterThan(box.bottom);
      expect(images[index]?.y).toBe(box.top);
      expect(images[index]?.src).toBe(feed.items[index]?.coverSrc);
    });
    expect(layout.height).toBeGreaterThan(layout.boxes.at(-1)?.bottom ?? Infinity);
  });

  it("gives the covers the covers' own shape and the width of the column less its margins", () => {
    const margin = WIDTH * ROOM_FEED.layout.marginX;
    for (const image of images) {
      expect(image.x).toBeCloseTo(margin);
      expect(image.width).toBeCloseTo(WIDTH - margin * 2);
      expect(image.width / image.height).toBeCloseTo(ROOM_FEED.layout.coverAspect);
    }
  });

  it("keeps every line inside its card and inside the column", () => {
    for (const text of texts) {
      expect(text.x).toBeGreaterThanOrEqual(0);
      expect(text.x + measure(text.text, text)).toBeLessThanOrEqual(WIDTH + 1);
    }
    const cards = layout.ops.filter(
      (op): op is ScreenRect => op.kind === "rect" && op.color === ROOM_FEED.colors.card,
    );
    layout.boxes.forEach((box, index) => {
      expect(cards[index]?.y).toBe(box.top);
      expect(cards[index]?.height).toBeCloseTo(box.bottom - box.top);
    });
  });

  it("shortens a long excerpt to its lines", () => {
    const excerptLines = texts.filter((text) => text.size === WIDTH * ROOM_FEED.layout.excerptSize);
    const ofLong = excerptLines.filter(
      (text) => text.y > (layout.boxes[1]?.top ?? 0) && text.y < (layout.boxes[1]?.bottom ?? 0),
    );
    expect(ofLong).toHaveLength(ROOM_FEED.layout.excerptMaxLines);
  });

  it("tags a sample post's cover like the page's card, and only that one", () => {
    const tags = texts.filter((text) => text.text === UI_TEXT.placeholderBadge);

    expect(tags).toHaveLength(1);
    const first = layout.boxes[0];
    const cover = images[0];
    expect(tags[0]?.y).toBeGreaterThan(first?.top ?? Infinity);
    expect(tags[0]?.y).toBeLessThan((cover?.y ?? 0) + (cover?.height ?? 0));
    expect(
      contrastRatio(parseHex(ROOM_FEED.colors.tagText), parseHex(ROOM_FEED.colors.tag)),
    ).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it("is only the heading for a feed without posts", () => {
    const empty = layoutFeed({ ...feed, items: [] }, WIDTH, measure);
    expect(empty.boxes).toEqual([]);
    expect(empty.ops.every((op) => op.kind === "text")).toBe(true);
  });

  it("reads every text colour at AA contrast on the card and on the background", () => {
    const { colors } = ROOM_FEED;
    for (const ground of [colors.card, colors.background]) {
      for (const color of [
        colors.heading,
        colors.subtitle,
        colors.title,
        colors.date,
        colors.excerpt,
      ]) {
        expect(contrastRatio(parseHex(color), parseHex(ground))).toBeGreaterThanOrEqual(AA_TEXT);
      }
    }
  });
});
