import { GraduationCap } from "@/components/ui/icons";
import type { EducationItem } from "@/content/schema";

export interface EducationListProps {
  items: readonly EducationItem[];
}

export function EducationList({ items }: EducationListProps) {
  return (
    <ol className="space-y-4">
      {items.map((item) => (
        <li key={item.id} className="flex gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-secondary/60 bg-secondary/15 text-secondary">
            <GraduationCap aria-hidden className="size-4" />
          </span>
          <div>
            <p className="font-semibold text-foreground">{item.degree}</p>
            <p className="text-sm text-foreground">{item.institution}</p>
            {/* No period when the dates are not known: nothing is better than a guess. */}
            {item.period ? <p className="text-sm text-foreground-muted">{item.period}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
