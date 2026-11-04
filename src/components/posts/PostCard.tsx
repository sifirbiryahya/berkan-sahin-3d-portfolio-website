import Image from "next/image";

import { Card } from "@/components/ui/Card";
import { PlaceholderBadge } from "@/components/ui/PlaceholderBadge";
import { POST_COVER, POST_COVER_SIZES } from "@/config/posts";
import { postHref } from "@/config/routes";
import type { Post } from "@/content/postSchema";
import { formatLongDate } from "@/lib/formatDate";

export interface PostCardProps {
  post: Pick<Post, "slug" | "title" | "date" | "excerpt" | "cover" | "placeholder">;
  /** Load the cover eagerly: for cards in the first row, which are the likely LCP element. */
  priority?: boolean;
}

/**
 * One card of the posts grid: cover, title, date and excerpt, the whole card is one link. The cover
 * is decorative (alt ""), because the title link right next to it already names the post.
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
      className="h-full"
      media={
        <div className="relative size-full">
          <Image
            src={post.cover.src}
            alt=""
            width={POST_COVER.width}
            height={POST_COVER.height}
            sizes={POST_COVER_SIZES.card}
            priority={priority}
            className="size-full object-cover transition-transform duration-(--duration-slow) ease-out-soft group-hover:scale-105 motion-reduce:group-hover:scale-100"
          />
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
