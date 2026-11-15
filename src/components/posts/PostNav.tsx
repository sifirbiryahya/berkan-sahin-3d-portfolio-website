import Link from "next/link";

import { ArrowLeft, ArrowRight } from "@/components/ui/icons";
import { POSTS_TEXT } from "@/config/posts";
import { postHref } from "@/config/routes";
import type { Post } from "@/content/postSchema";
import { cx } from "@/lib/cx";

type NeighbourPost = Pick<Post, "slug" | "title">;

export interface PostNavProps {
  /** The next post down the list (older, once the pinned ones are past). */
  previous: NeighbourPost | null;
  /** The next post up the list (newer, or a pinned one). */
  next: NeighbourPost | null;
}

const LINK_STYLES =
  "group flex flex-1 flex-col gap-1 rounded-lg border border-border bg-surface-raised/60 p-4 " +
  "transition-[border-color,box-shadow] duration-(--duration-base) ease-out-soft " +
  "hover:border-secondary hover:shadow-glow-secondary";

/** Previous (down the list) and next (up the list) post links at the end of a post. Renders nothing if neither exists. */
export function PostNav({ previous, next }: PostNavProps) {
  if (!previous && !next) return null;

  return (
    <nav aria-label={POSTS_TEXT.navLabel} className="mt-12 flex flex-col gap-4 sm:flex-row">
      {previous ? (
        <Link href={postHref(previous.slug)} prefetch={false} rel="prev" className={LINK_STYLES}>
          <span className="flex items-center gap-2 text-sm text-foreground-muted">
            <ArrowLeft aria-hidden className="size-4" />
            {POSTS_TEXT.previous}
          </span>
          <span className="font-serif text-lg font-semibold text-foreground">{previous.title}</span>
        </Link>
      ) : (
        <span className="hidden flex-1 sm:block" />
      )}
      {next ? (
        <Link
          href={postHref(next.slug)}
          prefetch={false}
          rel="next"
          className={cx(LINK_STYLES, "sm:items-end sm:text-right")}
        >
          <span className="flex items-center gap-2 text-sm text-foreground-muted">
            {POSTS_TEXT.next}
            <ArrowRight aria-hidden className="size-4" />
          </span>
          <span className="font-serif text-lg font-semibold text-foreground">{next.title}</span>
        </Link>
      ) : (
        <span className="hidden flex-1 sm:block" />
      )}
    </nav>
  );
}
