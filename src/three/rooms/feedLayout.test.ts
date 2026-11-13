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
    videoSrc: null,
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

  const pictureHeight = WIDTH / ROOM_FEED.aspect;
  const pad = WIDTH * ROOM_FEED.layout.padding;

  it("puts the posts under each other, in order, each card most of the picture tall", () => {
    expect(layout.boxes.map((box) => box.slug)).toEqual(["bir", "iki", "uc"]);
    layout.boxes.forEach((box, index) => {
      const next = layout.boxes[index + 1];
      expect(box.bottom - box.top).toBeCloseTo(pictureHeight * ROOM_FEED.layout.cardShare);
      // A card and the edge of the next one fit in the picture together: the feed shows it goes on.
      expect(box.bottom - box.top).toBeLessThan(pictureHeight);
      if (next !== undefined) expect(next.top).toBeGreaterThan(box.bottom);
      expect(images[index]?.src).toBe(feed.items[index]?.coverSrc);
    });
    expect(layout.height).toBeGreaterThan(layout.boxes.at(-1)?.bottom ?? Infinity);
  });

  it("shows the heading and the whole first post in the picture at the top of the feed", () => {
    expect(layout.boxes[0]?.bottom).toBeLessThanOrEqual(pictureHeight);
  });

  it("fills the card's height with the cover on the left, in the cover's shape", () => {
    const margin = WIDTH * ROOM_FEED.layout.marginX;
    images.forEach((image, index) => {
      const box = layout.boxes[index];
      expect(image.x).toBeCloseTo(margin + pad);
      expect(image.y).toBeCloseTo((box?.top ?? 0) + pad);
      expect(image.height).toBeCloseTo((box?.bottom ?? 0) - (box?.top ?? 0) - pad * 2);
      expect(image.width / image.height).toBeCloseTo(ROOM_FEED.layout.coverAspect);
      // Wider than half the column: the picture leads, the text sits beside it.
      expect(image.width).toBeGreaterThan((WIDTH - margin * 2) / 2);
    });
  });

  it("sets the text beside the cover and keeps it inside its card", () => {
    layout.boxes.forEach((box, index) => {
      const cover = images[index];
      // The sample tag is on the cover; every other line is the post's text.
      const lines = texts.filter(
        (text) => text.text !== UI_TEXT.placeholderBadge && text.y > box.top && text.y < box.bottom,
      );
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        expect(line.x).toBeGreaterThan((cover?.x ?? 0) + (cover?.width ?? 0));
        expect(line.y).toBeLessThanOrEqual(box.bottom - pad);
      }
    });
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

  it("draws a video post's chosen cover, or its first frame without one, with a play sign", () => {
    const video = "/videos/posts/bir-gun.mp4";
    const base = feed.items[2];
    if (base === undefined) throw new Error("the sample feed has three posts");
    const withVideo = layoutFeed(
      {
        ...feed,
        items: [
          { ...base, slug: "kapakli", videoSrc: video },
          { ...base, slug: "kapaksiz", coverSrc: null, videoSrc: video },
        ],
      },
      WIDTH,
      measure,
    );
    const covers = withVideo.ops.filter((op): op is FeedImage => op.kind === "image");
    const plays = withVideo.ops.filter((op) => op.kind === "play");

    expect(covers.map((cover) => [cover.src, cover.source])).toEqual([
      [base.coverSrc, "image"],
      [video, "video"],
    ]);
    expect(plays).toHaveLength(2);
    // Plain posts carry no play sign.
    expect(layout.ops.some((op) => op.kind === "play")).toBe(false);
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
