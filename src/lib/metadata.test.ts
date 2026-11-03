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

  it("is indexable unless noindex is requested", () => {
    expect(createPageMetadata(base).robots).toBeUndefined();
    expect(createPageMetadata({ ...base, noindex: true }).robots).toEqual({
      index: false,
      follow: false,
    });
  });
});
