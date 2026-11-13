import { describe, expect, it } from "vitest";

import { ROOM_SCREEN, ROOM_SCREEN_TEXT } from "@/config/roomScreen";
import { about } from "@/content/about";
import { contactPage } from "@/content/contact";
import { cv } from "@/content/cv";
import type { About } from "@/content/schema";

import { aboutProjection } from "./aboutProjection";
import { contactProjection } from "./contactProjection";
import { formatLongDate } from "./formatDate";
import { postsFeed, type FeedPost } from "./postsFeed";

const SAMPLE_POSTS: FeedPost[] = [
  {
    slug: "ikinci",
    title: "İkinci yazı",
    date: "2025-05-02",
    excerpt: "Daha yeni olan.",
    cover: { src: "/images/posts/ikinci.jpg", alt: "Kapak" },
    placeholder: true,
  },
  {
    slug: "birinci",
    title: "Birinci yazı",
    date: "2025-04-08",
    excerpt: "Daha eski olan.",
    cover: { src: "/images/posts/birinci.jpg", alt: "Kapak" },
    placeholder: false,
  },
];

describe("aboutProjection", () => {
  it("heads the wall with the page's heading and greeting and lists every fact", () => {
    const projection = aboutProjection(about);

    expect(projection.name).toBe(about.heading);
    expect(projection.title).toBe(about.greeting);
    expect(projection.columns).toBe(ROOM_SCREEN.columns.about);
    expect(JSON.stringify(projection)).toContain(about.intro);
    for (const fact of about.facts) expect(JSON.stringify(projection)).toContain(fact.label);
  });

  it("never projects sample text, and projects the longer text once it is real", () => {
    const sample: About = {
      ...about,
      more: { ...about.more, placeholder: true, paragraphs: ["Örnek metin"] },
    };
    const real: About = {
      ...about,
      more: { ...about.more, placeholder: false, paragraphs: ["Gerçek metin"] },
    };

    expect(JSON.stringify(aboutProjection(sample))).not.toContain("Örnek metin");
    const withMore = aboutProjection(real);
    expect(withMore.sections.at(-1)?.heading).toBe(ROOM_SCREEN_TEXT.aboutMore);
    expect(JSON.stringify(withMore)).toContain("Gerçek metin");
  });
});

describe("contactProjection", () => {
  const projection = contactProjection(contactPage);
  const everything = JSON.stringify(projection);

  it("shows the heading, the introduction, the quote and where the form is", () => {
    expect(projection.name).toBe(contactPage.heading);
    // The page's intro speaks of a form below it; the wall has its own line.
    expect(projection.title).toBe(ROOM_SCREEN_TEXT.contactWallIntro);
    expect(everything).toContain(contactPage.quote.text);
    expect(everything).toContain(contactPage.quote.author);
    expect(everything).toContain(ROOM_SCREEN_TEXT.contactWriteHint);
  });

  it("puts no e-mail address or phone number on the wall (docs/adr/0015)", () => {
    expect(projection.contact).toEqual([]);
    expect(everything).not.toContain(cv.profile.contact.email);
    expect(everything).not.toContain(cv.profile.contact.phone);
  });
});

describe("postsFeed", () => {
  it("keeps the order given and carries what a card of the feed shows", () => {
    const feed = postsFeed(SAMPLE_POSTS);

    expect(feed.items.map((item) => item.slug)).toEqual(["ikinci", "birinci"]);
    expect(feed.items[0]).toEqual({
      slug: "ikinci",
      title: "İkinci yazı",
      date: formatLongDate("2025-05-02"),
      excerpt: "Daha yeni olan.",
      coverSrc: "/images/posts/ikinci.jpg",
      videoSrc: null,
      placeholder: true,
    });
    expect(feed.items[1]?.placeholder).toBe(false);
  });

  it("carries a video post's video, and no cover when it has none", () => {
    const [item] = postsFeed([
      {
        slug: "video",
        title: "Bir gün",
        date: "2025-06-01",
        excerpt: "Arkadaşlarla.",
        video: { src: "/videos/posts/bir-gun.mp4", label: "Arkadaşlarla bir gün" },
        placeholder: false,
      },
    ]).items;

    expect(item?.coverSrc).toBeNull();
    expect(item?.videoSrc).toBe("/videos/posts/bir-gun.mp4");
  });

  it("is an empty feed for no posts", () => {
    expect(postsFeed([]).items).toEqual([]);
  });
});
