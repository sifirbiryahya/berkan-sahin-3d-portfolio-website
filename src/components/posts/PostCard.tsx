import Image from "next/image";

import { Card } from "@/components/ui/Card";
import { Play } from "@/components/ui/icons";
import { PlaceholderBadge } from "@/components/ui/PlaceholderBadge";
import {
  POST_COVER,
  POST_COVER_SIZES,
  POST_VIDEO_FIRST_FRAME_FRAGMENT,
  POSTS_TEXT,
} from "@/config/posts";
import { postHref } from "@/config/routes";
import type { Post } from "@/content/postSchema";
import { formatLongDate } from "@/lib/formatDate";

export interface PostCardProps {
  post: Pick<Post, "slug" | "title" | "date" | "excerpt" | "cover" | "video" | "placeholder">;
  /** Load the cover eagerly: for cards in the first row, which are the likely LCP element. */
  priority?: boolean;
}

const MEDIA_CLASS =
  "size-full object-cover transition-transform duration-(--duration-slow) ease-out-soft group-hover:scale-105 motion-reduce:group-hover:scale-100";

/**
 * One card of the posts grid: cover, title, date and excerpt, the whole card is one link. The cover
 * is decorative (alt ""), because the title link right next to it already names the post. A video
 * post without a cover shows its video's first frame (silent, never played here) and says "Video".
 */
export function PostCard({ post, priority = false }: PostCardProps) {
  return (
    <Card
      headingLevel={2}
      title={post.title}
      href={postHref(post.slug)}
      date={formatLongDate(post.date)}
      dateTime={post.date}
      excerpt={post.excerpt}
      className="h-full min-w-0"
      media={
        <div className="relative size-full">
          {post.cover !== undefined ? (
            <Image
              src={post.cover.src}
              alt=""
              width={POST_COVER.width}
              height={POST_COVER.height}
              sizes={POST_COVER_SIZES.card}
              priority={priority}
              className={MEDIA_CLASS}
            />
          ) : post.video !== undefined ? (
            <video
              src={`${post.video.src}${POST_VIDEO_FIRST_FRAME_FRAGMENT}`}
              muted
              playsInline
              preload="metadata"
              tabIndex={-1}
              aria-hidden
              className={MEDIA_CLASS}
            />
          ) : null}
          {post.video !== undefined ? (
            <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">
              <Play aria-hidden className="size-3" />
              {POSTS_TEXT.videoBadge}
            </span>
          ) : null}
          {post.placeholder ? (
            <span className="absolute top-2 left-2">
              <PlaceholderBadge />
            </span>
          ) : null}
        </div>
      }
    />
  );
}
