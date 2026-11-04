import { POST_GRID_EAGER_COVERS, POSTS_TEXT } from "@/config/posts";

import { PostCard, type PostCardProps } from "./PostCard";

export interface PostGridProps {
  posts: ReadonlyArray<PostCardProps["post"]>;
}

/** Three-column (responsive) list of post cards, in the order given. */
export function PostGrid({ posts }: PostGridProps) {
  if (posts.length === 0) {
    return <p className="text-foreground-muted">{POSTS_TEXT.empty}</p>;
  }

  return (
    <ul
      aria-label={POSTS_TEXT.gridLabel}
      className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
    >
      {posts.map((post, index) => (
        <li key={post.slug} className="flex">
          <PostCard post={post} priority={index < POST_GRID_EAGER_COVERS} />
        </li>
      ))}
    </ul>
  );
}
