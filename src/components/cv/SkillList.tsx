import { ProgressBar } from "@/components/ui/ProgressBar";
import type { SkillItem } from "@/content/schema";

export interface SkillListProps {
  items: readonly SkillItem[];
}

export function SkillList({ items }: SkillListProps) {
  return (
    <ul className="space-y-4">
      {items.map((skill) => (
        <li key={skill.id}>
          <ProgressBar label={skill.name} value={skill.level} />
        </li>
      ))}
    </ul>
  );
}
