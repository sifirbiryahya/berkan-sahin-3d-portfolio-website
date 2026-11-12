import type { CSSProperties } from "react";

import { InteriorPage } from "@/components/interior/InteriorPage";
import { PostGrid } from "@/components/posts/PostGrid";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { POST_GRID_MAX_HEIGHT, POSTS_TEXT } from "@/config/posts";
import { ROUTES } from "@/config/routes";
import { getAllPosts } from "@/content/posts";
import { createPageMetadata } from "@/lib/metadata";
import { postsFeed } from "@/lib/postsFeed";

export const metadata = createPageMetadata({
  title: POSTS_TEXT.heading,
  description: "Berkan Şahin'in yazıları: düşünceler, deneyimler ve günlük hayattan kesitler.",
  path: ROUTES.posts,
});

const scrollAreaStyle = { "--post-grid-max-height": POST_GRID_MAX_HEIGHT } as CSSProperties;

export default async function PostsPage() {
  const posts = await getAllPosts();

  return (
    // The same posts, as the feed the posts room projects on its wall (docs/adr/0015).
    <InteriorPage house="posts" feed={postsFeed(posts)}>
      <GlassPanel as="section" aria-labelledby="posts-heading" padding="lg">
        <header>
          <h1 id="posts-heading" className="font-serif text-4xl font-semibold text-foreground">
            {POSTS_TEXT.heading}
          </h1>
          <p className="mt-1 text-foreground">{POSTS_TEXT.subtitle}</p>
        </header>

        {/* On wide screens the grid scrolls inside the panel (design 04); the extra padding keeps
            focus rings and the hover lift of the cards from being clipped. The card links are
            focusable, so the scroll area is reachable by keyboard. */}
        <div
          style={scrollAreaStyle}
          className="-m-2 mt-4 p-2 lg:-mr-4 lg:max-h-(--post-grid-max-height) lg:overflow-y-auto lg:overscroll-contain lg:pr-4"
        >
          <PostGrid posts={posts} />
        </div>
      </GlassPanel>
    </InteriorPage>
  );
}
