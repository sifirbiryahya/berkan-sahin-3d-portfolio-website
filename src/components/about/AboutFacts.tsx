import { Gamepad2, MapPin, Sprout, TrendingUp, type LucideIcon } from "@/components/ui/icons";
import type { AboutFact } from "@/content/schema";

const FACT_ICONS: Record<AboutFact["icon"], LucideIcon> = {
  location: MapPin,
  interests: Gamepad2,
  outdoors: Sprout,
  growth: TrendingUp,
};

export interface AboutFactsProps {
  facts: readonly AboutFact[];
}

/** Short list of facts (place, interests) with a decorative icon each. */
export function AboutFacts({ facts }: AboutFactsProps) {
  return (
    <ul className="space-y-3">
      {facts.map((fact) => {
        const Icon = FACT_ICONS[fact.icon];
        return (
          <li key={fact.id} className="flex items-center gap-3 text-sm text-foreground">
            <Icon aria-hidden className="size-4 shrink-0 text-secondary" />
            <span className="min-w-0">{fact.label}</span>
          </li>
        );
      })}
    </ul>
  );
}
