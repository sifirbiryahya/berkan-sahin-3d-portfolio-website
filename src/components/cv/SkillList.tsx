import { Badge } from "@/components/ui/Badge";
import type { SkillGroup } from "@/content/schema";

export interface SkillListProps {
  groups: readonly SkillGroup[];
}

/**
 * Skills by kind: a chip per skill, and under the chips one line for each skill that has a
 * qualifier ("İngilizce: B2"). No levels: the CV does not claim any.
 */
export function SkillList({ groups }: SkillListProps) {
  return (
    <ul className="space-y-5">
      {groups.map((group) => {
        const detailed = group.items.filter((skill) => skill.detail !== undefined);
        return (
          <li key={group.id}>
            <h3 className="text-sm font-semibold text-foreground">{group.name}</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {group.items.map((skill) => (
                <li key={skill.id}>
                  <Badge>{skill.name}</Badge>
                </li>
              ))}
            </ul>
            {detailed.map((skill) => (
              <p key={skill.id} className="mt-2 text-sm text-foreground-muted">
                {skill.name}: {skill.detail}
              </p>
            ))}
          </li>
        );
      })}
    </ul>
  );
}
