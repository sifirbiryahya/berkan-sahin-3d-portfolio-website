import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { findAdjacentPosts, loadPosts, type LoadPostsOptions } from "./posts";

const REAL_POSTS: LoadPostsOptions = {
  postsDir: path.join(process.cwd(), "src", "content", "posts"),
  publicDir: path.join(process.cwd(), "public"),
  includeDrafts: false,
};

function mdx(frontmatter: Record<string, string>, body = "Merhaba dünya."): string {
  const lines = Object.entries(frontmatter).map(([key, value]) => `${key}: ${value}`);
  return `---\n${lines.join("\n")}\n---\n\n${body}\n`;
}

const base = {
  title: '"Başlık"',
  date: '"2025-04-12"',
  excerpt: '"Özet"',
  cover: '\n  src: "/images/posts/a.jpg"\n  alt: "Kapak"',
  tags: '["günlük"]',
};

describe("loadPosts (fixtures)", () => {
  let root: string;
  let options: LoadPostsOptions;

  async function writePost(name: string, content: string) {
    await writeFile(path.join(options.postsDir, name), content);
  }

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "posts-"));
    options = {
      postsDir: path.join(root, "posts"),
      publicDir: path.join(root, "public"),
      includeDrafts: false,
    };
    await mkdir(options.postsDir, { recursive: true });
    await mkdir(path.join(options.publicDir, "images", "posts"), { recursive: true });
    await writeFile(path.join(options.publicDir, "images", "posts", "a.jpg"), "x");
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("loads posts newest first, with slug and reading time", async () => {
    await writePost("eski.mdx", mdx({ ...base, date: '"2025-01-01"' }));
    await writePost("yeni.mdx", mdx({ ...base, date: '"2025-06-01"' }));
    await writePost("orta.mdx", mdx({ ...base, date: '"2025-03-01"' }));

    const posts = await loadPosts(options);

    expect(posts.map((post) => post.slug)).toEqual(["yeni", "orta", "eski"]);
    expect(posts[0]?.readingMinutes).toBe(1);
    expect(posts[0]?.source).toContain("Merhaba dünya.");
  });

  it("puts pinned posts first, even when they are older", async () => {
    await writePost("yeni.mdx", mdx({ ...base, date: '"2025-06-01"' }));
    await writePost("sabit.mdx", mdx({ ...base, date: '"2025-01-01"', pinned: "true" }));
    await writePost("orta.mdx", mdx({ ...base, date: '"2025-03-01"' }));

    const posts = await loadPosts(options);

    expect(posts.map((post) => post.slug)).toEqual(["sabit", "yeni", "orta"]);
    expect(posts[0]?.pinned).toBe(true);
  });

  it("orders several pinned posts by date, then slug", async () => {
    await writePost("b.mdx", mdx({ ...base, pinned: "true" }));
    await writePost("a.mdx", mdx({ ...base, pinned: "true" }));
    await writePost("c.mdx", mdx({ ...base, pinned: "true", date: '"2025-05-01"' }));

    expect((await loadPosts(options)).map((post) => post.slug)).toEqual(["c", "a", "b"]);
  });

  it("ignores files that are not .mdx", async () => {
    await writePost("a.mdx", mdx(base));
    await writePost("notlar.txt", "not a post");

    expect(await loadPosts(options)).toHaveLength(1);
  });

  it("hides drafts unless asked to include them", async () => {
    await writePost("taslak.mdx", mdx({ ...base, draft: "true" }));
    await writePost("yayin.mdx", mdx(base));

    expect((await loadPosts(options)).map((post) => post.slug)).toEqual(["yayin"]);
    expect(await loadPosts({ ...options, includeDrafts: true })).toHaveLength(2);
  });

  it("names the file and the field when frontmatter is invalid", async () => {
    await writePost("bozuk.mdx", mdx({ ...base, date: '"dün"' }));

    const failure = loadPosts(options);
    await expect(failure).rejects.toThrow(/Geçersiz frontmatter: src\/content\/posts\/bozuk\.mdx/);
    await expect(failure).rejects.toThrow(/date/);
  });

  it("rejects unknown frontmatter keys", async () => {
    await writePost("fazla.mdx", mdx({ ...base, author: '"Berkan"' }));

    await expect(loadPosts(options)).rejects.toThrow(/fazla\.mdx/);
  });

  it("rejects an invalid slug (file name)", async () => {
    await writePost("Yeni Yazı.mdx", mdx(base));

    await expect(loadPosts(options)).rejects.toThrow(/Geçersiz yazı dosya adı/);
  });

  it("fails when the cover file does not exist", async () => {
    await writePost(
      "kapaksiz.mdx",
      mdx({ ...base, cover: '\n  src: "/images/posts/yok.jpg"\n  alt: "Kapak"' }),
    );

    await expect(loadPosts(options)).rejects.toThrow(/Kapak dosyası bulunamadı: .*kapaksiz\.mdx/);
  });

  it("loads a post whose gallery files exist", async () => {
    await writePost(
      "galeri.mdx",
      mdx({ ...base, gallery: '\n  - src: "/images/posts/a.jpg"\n    alt: "Foto"' }),
    );

    const [post] = await loadPosts(options);

    expect(post?.gallery).toEqual([{ src: "/images/posts/a.jpg", alt: "Foto" }]);
  });

  it("fails naming the file and key when a gallery file does not exist", async () => {
    const gallery =
      '\n  - src: "/images/posts/a.jpg"\n    alt: "Var"\n  - src: "/images/posts/yok.jpg"\n    alt: "Yok"';
    await writePost("galeri.mdx", mdx({ ...base, gallery }));

    const failure = loadPosts(options);
    await expect(failure).rejects.toThrow(/Fotoğraf dosyası bulunamadı: .*galeri\.mdx/);
    await expect(failure).rejects.toThrow(/gallery\[1\]\.src: \/images\/posts\/yok\.jpg/);
  });

  describe("video signature", () => {
    const video = '\n  src: "/videos/posts/v.mp4"\n  label: "Klip"';
    const MP4_HEAD = Buffer.from([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    const WEBM_HEAD = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81]);

    async function writeVideo(head: Buffer) {
      await mkdir(path.join(options.publicDir, "videos", "posts"), { recursive: true });
      await writeFile(path.join(options.publicDir, "videos", "posts", "v.mp4"), head);
    }

    it("loads an .mp4 that really is MP4", async () => {
      await writeVideo(MP4_HEAD);
      await writePost("klip.mdx", mdx({ ...base, video }));

      expect((await loadPosts(options))[0]?.video?.src).toBe("/videos/posts/v.mp4");
    });

    it("rejects a WebM file named .mp4, naming the file", async () => {
      await writeVideo(WEBM_HEAD);
      await writePost("klip.mdx", mdx({ ...base, video }));

      const failure = loadPosts(options);
      await expect(failure).rejects.toThrow(/uzantısıyla uyuşmuyor: .*klip\.mdx/);
      await expect(failure).rejects.toThrow(/video\.src: \/videos\/posts\/v\.mp4/);
    });
  });

  it("fails with the file name when the MDX itself is broken", async () => {
    await writePost("kirik.mdx", mdx(base, "Açık kalan <Etiket> burada"));

    await expect(loadPosts(options)).rejects.toThrow(/Yazı derlenemedi: .*kirik\.mdx/);
  });
});

describe("findAdjacentPosts", () => {
  const posts = ["c", "b", "a"].map((slug) => ({ slug }));

  it("returns the older post as previous and the newer one as next", () => {
    expect(findAdjacentPosts(posts, "b")).toEqual({
      previous: { slug: "a" },
      next: { slug: "c" },
    });
  });

  it("has no next for the newest and no previous for the oldest", () => {
    expect(findAdjacentPosts(posts, "c").next).toBeNull();
    expect(findAdjacentPosts(posts, "a").previous).toBeNull();
  });

  it("returns nothing for an unknown slug", () => {
    expect(findAdjacentPosts(posts, "zzz")).toEqual({ previous: null, next: null });
  });
});

describe("the real posts", () => {
  it("are all valid, pinned first then newest first, with existing files", async () => {
    const posts = await loadPosts(REAL_POSTS);

    expect(posts.length).toBeGreaterThanOrEqual(3);
    const pinned = posts.filter((post) => post.pinned);
    expect(posts.slice(0, pinned.length)).toEqual(pinned);
    for (const group of [pinned, posts.filter((post) => !post.pinned)]) {
      const dates = group.map((post) => post.date);
      expect(dates).toEqual([...dates].sort().reverse());
    }
    expect(new Set(posts.map((post) => post.slug)).size).toBe(posts.length);
  });
});
