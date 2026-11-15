import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { compileMDX } from "next-mdx-remote/rsc";

import { InteriorPage } from "@/components/interior/InteriorPage";
import { mdxComponents } from "@/components/posts/mdxComponents";
import { PostGallery } from "@/components/posts/PostGallery";
import { PostMeta } from "@/components/posts/PostMeta";
import { PostNav } from "@/components/posts/PostNav";
import { PostVideo } from "@/components/posts/PostVideo";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { ArrowLeft } from "@/components/ui/icons";
import { PlaceholderBadge } from "@/components/ui/PlaceholderBadge";
import { POST_COVER, POST_COVER_SIZES, POSTS_TEXT } from "@/config/posts";
import { postHref, ROUTES } from "@/config/routes";
import { findAdjacentPosts, getAllPosts, getPostBySlug } from "@/content/posts";
import { createPageMetadata } from "@/lib/metadata";

/** Only the slugs from `generateStaticParams` exist; anything else is a 404. */
export const dynamicParams = false;

interface PostPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const posts = await getAllPosts();
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: PostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) notFound();

  return createPageMetadata({
    title: post.title,
    description: post.excerpt,
    path: postHref(post.slug),
    // A video post without a cover shares no picture (a link preview shows the title alone).
    ...(post.cover === undefined
      ? {}
      : {
          image: {
            url: post.cover.src,
            alt: post.cover.alt,
            width: POST_COVER.width,
            height: POST_COVER.height,
          },
        }),
    article: { publishedTime: post.date, tags: post.tags },
  });
}

export default async function PostPage({ params }: PostPageProps) {
  const { slug } = await params;
  const [post, posts] = await Promise.all([getPostBySlug(slug), getAllPosts()]);
  if (!post) notFound();

  const { content } = await compileMDX({
    source: post.source,
    options: { parseFrontmatter: true },
    components: mdxComponents,
  });
  const { previous, next } = findAdjacentPosts(posts, post.slug);

  return (
    // A post is not the posts house's own page: it never shows the posts room (docs/adr/0015).
    <InteriorPage house="posts" subpage>
      <GlassPanel as="article" aria-labelledby="post-title" padding="lg">
        <ButtonLink
          href={ROUTES.posts}
          prefetch={false}
          variant="secondary"
          size="sm"
          leadingIcon={<ArrowLeft aria-hidden className="size-4" />}
        >
          {POSTS_TEXT.back}
        </ButtonLink>

        <header className="mt-6">
          <h1 id="post-title" className="font-serif text-4xl font-semibold text-foreground">
            {post.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <PostMeta date={post.date} readingMinutes={post.readingMinutes} tags={post.tags} />
            {post.placeholder ? <PlaceholderBadge /> : null}
          </div>
        </header>

        {/* A video post shows its video (its cover until it plays); any other, its cover. */}
        {post.video !== undefined ? (
          <PostVideo
            video={post.video}
            poster={post.cover?.src}
            className="mt-6 aspect-video w-full max-w-prose rounded-xl bg-black object-contain"
          />
        ) : post.cover !== undefined ? (
          <Image
            src={post.cover.src}
            alt={post.cover.alt}
            width={POST_COVER.width}
            height={POST_COVER.height}
            sizes={POST_COVER_SIZES.page}
            priority
            fetchPriority="high"
            className="mt-6 aspect-video w-full max-w-prose rounded-xl object-cover"
          />
        ) : null}

        {post.gallery !== undefined ? (
          <PostGallery images={post.gallery} className="mt-6 flex flex-col gap-6" />
        ) : null}

        <div className="mt-6 max-w-prose">{content}</div>

        <PostNav previous={previous} next={next} />
      </GlassPanel>
    </InteriorPage>
  );
}
