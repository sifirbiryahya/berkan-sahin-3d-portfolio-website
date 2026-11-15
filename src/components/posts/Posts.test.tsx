import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { POSTS_TEXT } from "@/config/posts";
import { musicDucked, useMusicStore } from "@/store/music";

import { PostCard } from "./PostCard";
import { PostGallery } from "./PostGallery";
import { PostGrid } from "./PostGrid";
import { PostMeta } from "./PostMeta";
import { PostNav } from "./PostNav";
import { PostVideo } from "./PostVideo";

const VIDEO = { src: "/videos/posts/bir-gun.mp4", label: "Arkadaşlarla bir gün" };

const post = {
  slug: "yeni-bir-baslangic",
  title: "Yeni Bir Başlangıç",
  date: "2025-04-12",
  excerpt: "Hayat bazen güzel sürprizler sunar.",
  cover: { src: "/images/posts/yeni-bir-baslangic.jpg", alt: "Dağlar" },
  placeholder: false,
};

describe("PostCard", () => {
  it("is one link to the post with a Turkish date and the excerpt", () => {
    const { container } = render(<PostCard post={post} />);

    const link = screen.getByRole("link", { name: "Yeni Bir Başlangıç" });
    expect(link).toHaveAttribute("href", "/paylasimlar/yeni-bir-baslangic");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("12 Nisan 2025")).toHaveAttribute("datetime", "2025-04-12");
    expect(screen.getByText(post.excerpt)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2 })).toBeInTheDocument();
    // The cover is decorative: the title link already names the post.
    expect(container.querySelector("img")).toHaveAttribute("alt", "");
  });

  it("marks sample posts", () => {
    render(<PostCard post={{ ...post, placeholder: true }} />);

    expect(screen.getByText("Yer tutucu")).toBeInTheDocument();
  });

  it("shows a video post's first frame without a cover, silent and out of the tab order", () => {
    const { container } = render(<PostCard post={{ ...post, cover: undefined, video: VIDEO }} />);

    expect(container.querySelector("img")).toBeNull();
    const video = container.querySelector("video");
    expect(video).toHaveAttribute("src", `${VIDEO.src}#t=0.1`);
    expect(video?.muted).toBe(true);
    expect(video).toHaveAttribute("tabindex", "-1");
    expect(screen.getByText(POSTS_TEXT.videoBadge)).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("keeps a chosen cover on a video post's card", () => {
    const { container } = render(<PostCard post={{ ...post, video: VIDEO }} />);

    expect(container.querySelector("img")).not.toBeNull();
    expect(container.querySelector("video")).toBeNull();
    expect(screen.getByText(POSTS_TEXT.videoBadge)).toBeInTheDocument();
  });
});

describe("PostVideo", () => {
  it("is the browser's player, named, never autoplayed, with its cover as the poster", () => {
    const { container } = render(<PostVideo video={VIDEO} poster="/images/posts/kapak.jpg" />);
    const video = container.querySelector("video");

    expect(video).toHaveAttribute("controls");
    expect(video).toHaveAttribute("aria-label", VIDEO.label);
    expect(video).not.toHaveAttribute("autoplay");
    expect(video).toHaveAttribute("poster", "/images/posts/kapak.jpg");
    expect(video).toHaveAttribute("src", VIDEO.src);
    expect(video).toHaveAttribute("preload", "none");
    expect(container.querySelector("track")).toBeNull();
  });

  it("without a cover loads just enough to show its first frame", () => {
    const { container } = render(<PostVideo video={VIDEO} />);
    const video = container.querySelector("video");

    expect(video).toHaveAttribute("preload", "metadata");
    expect(video?.getAttribute("src")).toMatch(/#t=/);
  });

  it("rests the background music while it plays, and gives it back when it stops or is left", () => {
    const { container, unmount } = render(<PostVideo video={VIDEO} />);
    const video = container.querySelector("video");
    if (video === null) throw new Error("the player is a video element");

    fireEvent.play(video);
    expect(musicDucked(useMusicStore.getState())).toBe(true);
    fireEvent.pause(video);
    expect(musicDucked(useMusicStore.getState())).toBe(false);

    fireEvent.play(video);
    unmount();
    expect(musicDucked(useMusicStore.getState())).toBe(false);
  });

  it("offers Turkish captions when the post has them", () => {
    const captions = "/videos/posts/bir-gun.vtt";
    const { container } = render(<PostVideo video={{ ...VIDEO, captions }} />);

    expect(container.querySelector("track")).toHaveAttribute("src", captions);
    expect(container.querySelector("track")).toHaveAttribute("srclang", "tr");
    // Without a cover, the first frame stands in for one.
    expect(container.querySelector("video")).toHaveAttribute("src", `${VIDEO.src}#t=0.1`);
  });
});

describe("PostGallery", () => {
  const images = [
    { src: "/images/posts/bir.jpg", alt: "Birinci fotoğraf" },
    { src: "/images/posts/iki.jpg", alt: "İkinci fotoğraf" },
  ];

  it("is a labelled list with one figure and one described image per photo", () => {
    render(<PostGallery images={images} />);

    const list = screen.getByRole("list", { name: POSTS_TEXT.galleryLabel });
    expect(within(list).getAllByRole("listitem")).toHaveLength(images.length);
    expect(within(list).getAllByRole("figure")).toHaveLength(images.length);
    for (const image of images) {
      expect(within(list).getByRole("img", { name: image.alt })).toBeInTheDocument();
    }
  });

  it("loads its photos lazily, so the cover stays the first picture", () => {
    render(<PostGallery images={images} />);

    for (const img of screen.getAllByRole("img")) {
      expect(img).toHaveAttribute("loading", "lazy");
    }
  });
});

describe("PostGrid", () => {
  it("lists the posts in the order given", () => {
    const second = { ...post, slug: "ikinci", title: "İkinci Yazı" };
    render(<PostGrid posts={[post, second]} />);

    const items = within(screen.getByRole("list", { name: "Yazı listesi" })).getAllByRole(
      "listitem",
    );
    expect(items.map((item) => within(item).getByRole("heading").textContent)).toEqual([
      "Yeni Bir Başlangıç",
      "İkinci Yazı",
    ]);
  });

  it("says so when there are no posts", () => {
    render(<PostGrid posts={[]} />);

    expect(screen.getByText("Henüz yayınlanmış bir yazı yok.")).toBeInTheDocument();
  });
});

describe("PostMeta", () => {
  it("shows date, reading time and tags", () => {
    render(<PostMeta date="2025-04-12" readingMinutes={3} tags={["günlük", "doğa"]} />);

    expect(screen.getByText("12 Nisan 2025")).toBeInTheDocument();
    expect(screen.getByText("3 dk okuma")).toBeInTheDocument();
    expect(
      within(screen.getByRole("list", { name: "Etiketler" })).getAllByRole("listitem"),
    ).toHaveLength(2);
  });

  it("omits the tag list when there are no tags", () => {
    render(<PostMeta date="2025-04-12" readingMinutes={1} tags={[]} />);

    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});

describe("PostNav", () => {
  it("links to the older and the newer post", () => {
    render(
      <PostNav
        previous={{ slug: "eski", title: "Eski Yazı" }}
        next={{ slug: "yeni", title: "Yeni Yazı" }}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Yazılar arasında gezinme" });
    expect(within(nav).getByRole("link", { name: /Önceki yazı/ })).toHaveAttribute(
      "href",
      "/paylasimlar/eski",
    );
    expect(within(nav).getByRole("link", { name: /Sonraki yazı/ })).toHaveAttribute(
      "href",
      "/paylasimlar/yeni",
    );
  });

  it("renders nothing without neighbours", () => {
    const { container } = render(<PostNav previous={null} next={null} />);

    expect(container).toBeEmptyDOMElement();
  });
});
