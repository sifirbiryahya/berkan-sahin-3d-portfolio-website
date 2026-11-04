import { describe, expect, it } from "vitest";

import { createPageMetadata } from "./metadata";

describe("createPageMetadata", () => {
  const base = { title: "CV", description: "Eğitim ve deneyim.", path: "/cv" };

  it("sets title, description and canonical", () => {
    const metadata = createPageMetadata(base);

    expect(metadata.title).toBe("CV");
    expect(metadata.description).toBe(base.description);
    expect(metadata.alternates?.canonical).toBe("/cv");
  });

  it("builds a complete Open Graph object including site name and locale", () => {
    const metadata = createPageMetadata(base);

    expect(metadata.openGraph).toMatchObject({
      title: "CV | Berkan Şahin",
      url: "/cv",
      siteName: "Berkan Şahin",
      locale: "tr_TR",
      type: "website",
    });
  });

  it("adds a share image and article details for blog posts", () => {
    const image = { url: "/images/posts/a.jpg", alt: "Kapak", width: 1200, height: 675 };
    const metadata = createPageMetadata({
      ...base,
      image,
      article: { publishedTime: "2025-04-12", tags: ["günlük"] },
    });

    expect(metadata.openGraph).toMatchObject({
      type: "article",
      publishedTime: "2025-04-12",
      tags: ["günlük"],
      images: [image],
    });
  });

  it("has no images by default", () => {
    expect(createPageMetadata(base).openGraph).not.toHaveProperty("images");
  });

  it("is indexable unless noindex is requested", () => {
    expect(createPageMetadata(base).robots).toBeUndefined();
    expect(createPageMetadata({ ...base, noindex: true }).robots).toEqual({
      index: false,
      follow: false,
    });
  });
});
