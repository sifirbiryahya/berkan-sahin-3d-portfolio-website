import { describe, expect, it } from "vitest";

import { countWords, readingMinutes, stripFrontmatter } from "./readingTime";

describe("stripFrontmatter", () => {
  it("removes the leading YAML block", () => {
    expect(stripFrontmatter('---\ntitle: "A"\n---\nMerhaba dünya')).toBe("Merhaba dünya");
  });

  it("handles Windows line endings", () => {
    expect(stripFrontmatter("---\r\ntitle: A\r\n---\r\nGövde")).toBe("Gövde");
  });

  it("leaves text without frontmatter untouched", () => {
    expect(stripFrontmatter("Merhaba\n---\nikinci")).toBe("Merhaba\n---\nikinci");
  });
});

describe("countWords", () => {
  it("counts Turkish words including special letters", () => {
    expect(countWords("Çağrı şöyle güzel ığdır")).toBe(4);
  });

  it("ignores markdown syntax, code, images and tags", () => {
    const markdown = [
      "## Başlık",
      "- madde bir",
      "> alıntı **kalın**",
      "[bağlantı metni](https://example.com/uzun/yol)",
      "![resim](/x.jpg)",
      "`kod`",
      "```\nconst a = 1;\n```",
      "<Callout>etiket</Callout>",
    ].join("\n");
    // Başlık, madde, bir, alıntı, kalın, bağlantı, metni, etiket
    expect(countWords(markdown)).toBe(8);
  });

  it("returns 0 for empty text", () => {
    expect(countWords("")).toBe(0);
  });
});

describe("readingMinutes", () => {
  const words = (count: number) => Array.from({ length: count }, () => "kelime").join(" ");

  it("is at least one minute", () => {
    expect(readingMinutes("---\ntitle: A\n---\nkısa")).toBe(1);
    expect(readingMinutes("")).toBe(1);
  });

  it("rounds up at 200 words per minute", () => {
    expect(readingMinutes(words(200))).toBe(1);
    expect(readingMinutes(words(201))).toBe(2);
    expect(readingMinutes(words(600))).toBe(3);
  });

  it("does not count the frontmatter", () => {
    expect(readingMinutes(`---\ntitle: ${words(500)}\n---\n${words(10)}`)).toBe(1);
  });
});
