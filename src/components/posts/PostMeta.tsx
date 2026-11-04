import { POSTS_TEXT } from "@/config/posts";
import { Badge } from "@/components/ui/Badge";
import { formatLongDate } from "@/lib/formatDate";

export interface PostMetaProps {
  date: string;
  readingMinutes: number;
  tags: readonly string[];
}

/** Date, reading time and tags of one post. */
export function PostMeta({ date, readingMinutes, tags }: PostMetaProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-foreground-muted">
      <time dateTime={date}>{formatLongDate(date)}</time>
      <span aria-hidden>·</span>
      <span>{POSTS_TEXT.readingTime(readingMinutes)}</span>
      {tags.length > 0 ? (
        <ul aria-label="Etiketler" className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li key={tag}>
              <Badge>{tag}</Badge>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
