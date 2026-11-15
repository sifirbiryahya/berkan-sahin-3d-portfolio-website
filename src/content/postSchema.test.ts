import { describe, expect, it } from "vitest";

import { POST_LIMITS } from "@/config/posts";

import { postFrontmatterSchema, postSlugSchema } from "./postSchema";

const valid = {
  title: "Yeni Bir Başlangıç",
  date: "2025-04-12",
  excerpt: "Kısa bir özet.",
  cover: { src: "/images/posts/yeni-bir-baslangic.jpg", alt: "Dağlar" },
  tags: ["günlük", "yapay-zeka"],
};

describe("postFrontmatterSchema", () => {
  it("accepts valid frontmatter and applies defaults", () => {
    const result = postFrontmatterSchema.parse(valid);
    expect(result.draft).toBe(false);
    expect(result.placeholder).toBe(false);
    expect(result.pinned).toBe(false);
    expect(result.gallery).toBeUndefined();
  });

  it("accepts a pinned post", () => {
    expect(postFrontmatterSchema.parse({ ...valid, pinned: true }).pinned).toBe(true);
    expect(postFrontmatterSchema.safeParse({ ...valid, pinned: "yes" }).success).toBe(false);
  });

  it("trims text", () => {
    expect(postFrontmatterSchema.parse({ ...valid, title: "  Başlık  " }).title).toBe("Başlık");
  });

  it.each([
    ["empty title", { title: "  " }],
    ["title too long", { title: "a".repeat(121) }],
    ["empty excerpt", { excerpt: "" }],
    ["natural-language date", { date: "dün" }],
    ["impossible date", { date: "2025-02-30" }],
    ["datetime instead of date", { date: "2025-04-12T10:00:00Z" }],
    ["cover outside public/images/posts", { cover: { src: "/images/x.jpg", alt: "a" } }],
    ["cover with parent path", { cover: { src: "/images/posts/../../x.jpg", alt: "a" } }],
    ["cover without alt", { cover: { src: "/images/posts/a.jpg", alt: "" } }],
    ["too many tags", { tags: ["a", "b", "c", "d", "e", "f", "g"] }],
    ["tag with space", { tags: ["iki kelime"] }],
    ["tag with capital", { tags: ["Günlük"] }],
    ["draft not a boolean", { draft: "yes" }],
    ["unknown key", { author: "Berkan" }],
    ["empty gallery", { gallery: [] }],
    ["gallery outside public/images/posts", { gallery: [{ src: "/images/x.jpg", alt: "a" }] }],
    ["gallery with parent path", { gallery: [{ src: "/images/posts/../../x.jpg", alt: "a" }] }],
    ["gallery without alt", { gallery: [{ src: "/images/posts/a.jpg", alt: "  " }] }],
    ["cover that is an SVG", { cover: { src: "/images/posts/a.svg", alt: "a" } }],
    ["gallery photo that is an SVG", { gallery: [{ src: "/images/posts/a.svg", alt: "a" }] }],
    [
      "the same gallery photo twice",
      {
        gallery: [
          { src: "/images/posts/a.jpg", alt: "a" },
          { src: "/images/posts/a.jpg", alt: "b" },
        ],
      },
    ],
    [
      "more photos than the gallery limit",
      {
        gallery: Array.from({ length: POST_LIMITS.galleryMax + 1 }, (_, index) => ({
          src: `/images/posts/foto-${index}.jpg`,
          alt: "Fotoğraf",
        })),
      },
    ],
    ["video outside public/videos/posts", { video: { src: "/videos/a.mp4", label: "a" } }],
    ["video with parent path", { video: { src: "/videos/posts/../a.mp4", label: "a" } }],
    ["video of another format", { video: { src: "/videos/posts/a.avi", label: "a" } }],
    ["video without label", { video: { src: "/videos/posts/a.mp4", label: " " } }],
    [
      "captions that are not WebVTT",
      { video: { src: "/videos/posts/a.mp4", label: "a", captions: "/videos/posts/a.srt" } },
    ],
  ])("rejects %s", (_name, override) => {
    expect(postFrontmatterSchema.safeParse({ ...valid, ...override }).success).toBe(false);
  });

  it("accepts a video post with or without a cover, but not a post with neither", () => {
    const video = { src: "/videos/posts/bir-gun.MP4", label: "Arkadaşlarla bir gün" };
    expect(postFrontmatterSchema.safeParse({ ...valid, video }).success).toBe(true);
    expect(postFrontmatterSchema.safeParse({ ...valid, cover: undefined, video }).success).toBe(
      true,
    );
    expect(postFrontmatterSchema.safeParse({ ...valid, cover: undefined }).success).toBe(false);
  });

  it("accepts a gallery up to the limit", () => {
    const photo = (index: number) => ({ src: `/images/posts/foto-${index}.jpg`, alt: "Fotoğraf" });
    const gallery = Array.from({ length: POST_LIMITS.galleryMax }, (_, index) => photo(index));

    expect(postFrontmatterSchema.parse({ ...valid, gallery }).gallery).toHaveLength(
      POST_LIMITS.galleryMax,
    );
  });

  it("rejects a missing field", () => {
    expect(postFrontmatterSchema.safeParse({ ...valid, excerpt: undefined }).success).toBe(false);
  });
});

describe("postSlugSchema", () => {
  it("accepts kebab-case ascii slugs", () => {
    expect(postSlugSchema.safeParse("yeni-bir-baslangic").success).toBe(true);
    expect(postSlugSchema.safeParse("2025-notlari").success).toBe(true);
  });

  it.each(["Yeni-Yazi", "yeni_yazi", "yeni yazı", "çay", "-baslangic", "son-", "a--b", ""])(
    "rejects %j",
    (slug) => {
      expect(postSlugSchema.safeParse(slug).success).toBe(false);
    },
  );
});
