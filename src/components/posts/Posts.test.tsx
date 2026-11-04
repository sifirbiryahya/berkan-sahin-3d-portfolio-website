import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PostCard } from "./PostCard";
import { PostGrid } from "./PostGrid";
import { PostMeta } from "./PostMeta";
import { PostNav } from "./PostNav";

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
