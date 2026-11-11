import type { ExperienceItem } from "@/content/schema";

export interface ExperienceTimelineProps {
  items: readonly ExperienceItem[];
}

/** Vertical timeline: a hairline with an amber dot per position, newest first. */
export function ExperienceTimeline({ items }: ExperienceTimelineProps) {
  return (
    <ol className="space-y-5 border-l border-border-strong pl-5">
      {items.map((item) => (
        <li key={item.id} className="relative">
          <span
            aria-hidden
            className="absolute top-1.5 -left-[1.6875rem] size-2.5 rounded-full bg-secondary ring-4 ring-background"
          />
          <p className="font-semibold text-foreground">{item.role}</p>
          <p className="text-sm text-foreground">{item.company}</p>
          <p className="text-sm text-foreground-muted">{item.period}</p>
          {item.highlights && item.highlights.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-foreground marker:text-secondary">
              {item.highlights.map((highlight) => (
                <li key={highlight}>{highlight}</li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
