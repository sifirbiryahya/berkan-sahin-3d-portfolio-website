import type { Metadata } from "next";

import { SITE } from "@/config/site";

export interface PageMetadataInput {
  /** Page title without the site name; the root layout's title template appends it. */
  title: string;
  description: string;
  /** Route path, e.g. "/cv". Resolved against `metadataBase`. */
  path: string;
  /** Keep the page out of search results (used by "coming soon" pages). */
  noindex?: boolean;
}

/**
 * Title, description, canonical and Open Graph for an interior page. A page's `openGraph`
 * replaces the root layout's object (no deep merge), so site name and locale are repeated here.
 */
export function createPageMetadata({
  title,
  description,
  path,
  noindex = false,
}: PageMetadataInput): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: `${title} | ${SITE.name}`,
      description,
      url: path,
      siteName: SITE.name,
      locale: SITE.locale,
      type: "website",
    },
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
  };
}
