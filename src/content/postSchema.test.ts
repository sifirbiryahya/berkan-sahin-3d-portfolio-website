import { describe, expect, it } from "vitest";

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
