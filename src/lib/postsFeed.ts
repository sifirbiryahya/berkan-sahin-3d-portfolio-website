import { POSTS_TEXT } from "@/config/posts";
import type { Post } from "@/content/postSchema";

import { formatLongDate } from "./formatDate";
import type { FeedProjection } from "./projection";

/** What of a post the feed needs: the page passes this much to the client, no body. */
export type FeedPost = Pick<
  Post,
  "slug" | "title" | "date" | "excerpt" | "cover" | "video" | "placeholder"
>;

/**
 * The posts as the feed on the wall of the posts room (docs/adr/0015), in the order given (the
 * page's: pinned first, then newest first), under the page's own heading. Pure; the result is plain data that crosses
 * from the server page to the scene.
 */
export function postsFeed(posts: readonly FeedPost[]): FeedProjection {
  return {
    heading: POSTS_TEXT.heading,
    subtitle: POSTS_TEXT.subtitle,
    items: posts.map((post) => ({
      slug: post.slug,
      title: post.title,
      date: formatLongDate(post.date),
      excerpt: post.excerpt,
      coverSrc: post.cover?.src ?? null,
      videoSrc: post.video?.src ?? null,
      placeholder: post.placeholder,
    })),
  };
}
