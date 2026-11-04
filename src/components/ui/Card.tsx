import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { cx } from "@/lib/cx";

type HeadingLevel = 2 | 3 | 4;

export interface CardProps {
  title: string;
  /** Makes the whole card one link (the title is the link text). Omit for a static card. */
  href?: ComponentProps<typeof Link>["href"];
  /** Human-readable date, e.g. "12 Nisan 2025". */
  date?: string;
  /** Machine-readable date for `<time dateTime>`, e.g. "2025-04-12". */
  dateTime?: string;
  excerpt?: string;
  /** Cover image or placeholder; decorative unless the image carries its own alt text. */
  media?: ReactNode;
  /** Heading level of the title, so the page outline stays correct. */
  headingLevel?: HeadingLevel;
  className?: string | undefined;
}

/** Share (blog post) card. With `href` it is a single tab stop: a "stretched" title link. */
export function Card({
  title,
  href,
  date,
  dateTime,
  excerpt,
  media,
  headingLevel = 3,
  className,
}: CardProps) {
  const Heading = `h${headingLevel}` as const;

  return (
    <article
      className={cx(
        "group relative flex flex-col overflow-hidden rounded-xl border border-border bg-surface-raised/80 shadow-raised",
        "transition-[transform,border-color,box-shadow] duration-(--duration-base) ease-out-soft",
        "has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring",
        href &&
          "hover:-translate-y-0.5 hover:border-secondary hover:shadow-glow-secondary motion-reduce:hover:translate-y-0",
        className,
      )}
    >
      {media ? <div className="aspect-video w-full overflow-hidden bg-surface">{media}</div> : null}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <Heading className="font-serif text-lg font-semibold text-foreground">
          {href ? (
            <Link
              href={href}
              className="outline-none after:absolute after:inset-0 after:content-['']"
            >
              {title}
            </Link>
          ) : (
            title
          )}
        </Heading>
        {date ? (
          <time dateTime={dateTime} className="text-xs text-foreground-muted">
            {date}
          </time>
        ) : null}
        {excerpt ? <p className="text-sm text-foreground-muted">{excerpt}</p> : null}
      </div>
    </article>
  );
}
