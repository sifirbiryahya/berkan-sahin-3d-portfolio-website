import Image from "next/image";

import { Card } from "@/components/ui/Card";
import { PlaceholderBadge } from "@/components/ui/PlaceholderBadge";
import { POST_COVER } from "@/config/posts";
import { postHref } from "@/config/routes";
import type { Post } from "@/content/postSchema";
import { formatLongDate } from "@/lib/formatDate";

const COVER_SIZES = "(min-width: 1024px) 280px, (min-width: 640px) 45vw, 90vw";

export interface PostCardProps {
  post: Pick<Post, "slug" | "title" | "date" | "excerpt" | "cover" | "placeholder">;
}

/** One card of the posts grid: cover, title, date and excerpt, the whole card is one link. */
export function PostCard({ post }: PostCardProps) {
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
            alt={post.cover.alt}
            width={POST_COVER.width}
            height={POST_COVER.height}
            sizes={COVER_SIZES}
            className="size-full object-cover transition-transform duration-(--duration-slow) ease-out-soft group-hover:scale-105"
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
