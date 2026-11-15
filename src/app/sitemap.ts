import type { MetadataRoute } from "next";

import { env } from "@/config/env";
import { getAllPosts } from "@/content/posts";
import { buildSitemap } from "@/lib/seo";

/** Every public page and post. The developer-only design system is not listed (it answers 404). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await getAllPosts();
  return buildSitemap(env.NEXT_PUBLIC_SITE_URL, posts);
}
