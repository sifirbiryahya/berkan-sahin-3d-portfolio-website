import type { HobbyItem } from "@/content/schema";

export interface HobbyListProps {
  items: readonly HobbyItem[];
}

export function HobbyList({ items }: HobbyListProps) {
  return (
    <ul className="list-disc space-y-2 pl-5 text-sm text-foreground marker:text-secondary">
      {items.map((item) => (
        <li key={item.id}>{item.label}</li>
      ))}
    </ul>
  );
}
