import type { Profile } from "@/content/schema";

export interface ProfileSummaryProps {
  profile: Profile;
}

/** Who the CV belongs to and what they are after: name, title and the career goal. */
export function ProfileSummary({ profile }: ProfileSummaryProps) {
  return (
    <div>
      <p className="font-serif text-2xl font-semibold text-foreground">{profile.name}</p>
      <p className="text-secondary">{profile.title}</p>
      <p className="mt-3 max-w-prose text-foreground">{profile.goal}</p>
    </div>
  );
}
