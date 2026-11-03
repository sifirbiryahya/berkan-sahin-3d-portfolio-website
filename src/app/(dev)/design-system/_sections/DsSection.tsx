import type { ReactNode } from "react";

interface DsSectionProps {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}

/** A titled block of the design-system page. */
export function DsSection({ id, title, description, children }: DsSectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="flex scroll-mt-6 flex-col gap-6 border-t border-border pt-10"
    >
      <header className="flex flex-col gap-2">
        <h2 id={`${id}-title`} className="font-serif text-3xl font-semibold text-foreground">
          {title}
        </h2>
        {description ? <p className="max-w-prose text-foreground-muted">{description}</p> : null}
      </header>
      {children}
    </section>
  );
}

export function DsSubheading({ children }: { children: ReactNode }) {
  return <h3 className="text-sm font-semibold tracking-wide text-secondary">{children}</h3>;
}
