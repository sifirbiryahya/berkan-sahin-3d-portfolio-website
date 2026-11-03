import { GlassPanel } from "@/components/ui/GlassPanel";

export interface ComingSoonProps {
  title: string;
}

/** Stand-in body of an interior page whose content arrives in a later stage. */
export function ComingSoon({ title }: ComingSoonProps) {
  return (
    <GlassPanel as="section" padding="lg" className="max-w-md">
      <h1 className="font-serif text-3xl font-semibold text-foreground">{title}</h1>
      <p className="mt-4 text-foreground">Bu sayfa çok yakında burada olacak.</p>
    </GlassPanel>
  );
}
