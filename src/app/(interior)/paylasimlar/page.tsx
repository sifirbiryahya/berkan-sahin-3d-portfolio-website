import { ComingSoon } from "@/components/interior/ComingSoon";
import { InteriorPage } from "@/components/interior/InteriorPage";
import { ROUTES } from "@/config/routes";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Paylaşımlar",
  description: "Berkan Şahin'in yazıları ve paylaşımları yakında burada.",
  path: ROUTES.posts,
  noindex: true,
});

/** Placeholder until the posts arrive (stage 3). */
export default function PostsPage() {
  return (
    <InteriorPage house="posts">
      <ComingSoon title="Paylaşımlar" />
    </InteriorPage>
  );
}
