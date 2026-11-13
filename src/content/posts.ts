import "server-only";

import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { compileMDX } from "next-mdx-remote/rsc";
import { cache } from "react";
import { z } from "zod";

import { POSTS_DIR } from "@/config/posts";
import { readingMinutes } from "@/lib/readingTime";

import { postFrontmatterSchema, postSlugSchema, type Post } from "./postSchema";

const MDX_EXTENSION = ".mdx";

export interface LoadPostsOptions {
  /** Absolute directory of the `.mdx` files. */
  postsDir: string;
  /** Absolute `public/` directory, used to check that every cover file exists. */
  publicDir: string;
  includeDrafts: boolean;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function loadPostFile(
  fileName: string,
  { postsDir, publicDir }: LoadPostsOptions,
): Promise<Post> {
  const where = `${POSTS_DIR}/${fileName}`;
  const slug = fileName.slice(0, -MDX_EXTENSION.length);

  const slugResult = postSlugSchema.safeParse(slug);
  if (!slugResult.success) {
    throw new Error(`Geçersiz yazı dosya adı: ${where}\n${z.prettifyError(slugResult.error)}`);
  }

  const source = await readFile(path.join(postsDir, fileName), "utf8");

  let rawFrontmatter: Record<string, unknown>;
  try {
    // Compiling here (not only on the post page) makes MDX syntax errors fail the build too.
    ({ frontmatter: rawFrontmatter } = await compileMDX<Record<string, unknown>>({
      source,
      options: { parseFrontmatter: true },
    }));
  } catch (error) {
    throw new Error(`Yazı derlenemedi: ${where}\n${describeError(error)}`, { cause: error });
  }

  const parsed = postFrontmatterSchema.safeParse(rawFrontmatter);
  if (!parsed.success) {
    throw new Error(`Geçersiz frontmatter: ${where}\n${z.prettifyError(parsed.error)}`);
  }

  // Every file the post points at must ship with it.
  const files = [
    { key: "cover.src", label: "Kapak", src: parsed.data.cover?.src },
    { key: "video.src", label: "Video", src: parsed.data.video?.src },
    { key: "video.captions", label: "Altyazı", src: parsed.data.video?.captions },
  ];
  for (const file of files) {
    if (file.src === undefined) continue;
    try {
      await access(path.join(publicDir, file.src));
    } catch {
      throw new Error(`${file.label} dosyası bulunamadı: ${where}\n  ${file.key}: ${file.src}`);
    }
  }

  return { ...parsed.data, slug, source, readingMinutes: readingMinutes(source) };
}

/**
 * Reads, validates and sorts (newest first) every post in a directory. Any invalid file throws an
 * error that names the file, so a bad post fails `next build` instead of shipping.
 */
export async function loadPosts(options: LoadPostsOptions): Promise<Post[]> {
  const entries = await readdir(options.postsDir);
  const files = entries.filter((name) => name.endsWith(MDX_EXTENSION)).sort();

  const posts = await Promise.all(files.map((file) => loadPostFile(file, options)));

  return posts
    .filter((post) => options.includeDrafts || !post.draft)
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

export interface AdjacentPosts<Item> {
  /** The next older post, if any (the list is sorted newest → oldest). */
  previous: Item | null;
  /** The next newer post, if any. */
  next: Item | null;
}

export function findAdjacentPosts<Item extends { slug: string }>(
  posts: readonly Item[],
  slug: string,
): AdjacentPosts<Item> {
  const index = posts.findIndex((post) => post.slug === slug);
  if (index === -1) return { previous: null, next: null };
  return { previous: posts[index + 1] ?? null, next: posts[index - 1] ?? null };
}

// Posts are read while the pages are prerendered at build time. The ignore comments stop Turbopack
// from tracing the whole project into the server bundle because of these dynamic paths.
function loadSitePosts(): Promise<Post[]> {
  return loadPosts({
    postsDir: path.join(/* turbopackIgnore: true */ process.cwd(), POSTS_DIR),
    publicDir: path.join(/* turbopackIgnore: true */ process.cwd(), "public"),
    includeDrafts: process.env.NODE_ENV === "development",
  });
}

/** One load per process outside development: every prerendered page shares it. */
let productionPosts: Promise<Post[]> | undefined;

/**
 * All visible posts, newest first. Drafts appear in `next dev` only. In development the files are
 * re-read per request so edits show up; otherwise they are read (and compiled) once.
 */
export function getAllPosts(): Promise<Post[]> {
  if (process.env.NODE_ENV === "development") return cachePerRequest();
  productionPosts ??= loadSitePosts();
  return productionPosts;
}

const cachePerRequest = cache(loadSitePosts);

export async function getPostBySlug(slug: string): Promise<Post | null> {
  const posts = await getAllPosts();
  return posts.find((post) => post.slug === slug) ?? null;
}
