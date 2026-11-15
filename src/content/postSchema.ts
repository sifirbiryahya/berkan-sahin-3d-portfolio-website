import { z } from "@/lib/zod";

import {
  POST_COVER_PUBLIC_PREFIX,
  POST_IMAGE_EXTENSIONS,
  POST_LIMITS,
  POST_CAPTIONS_EXTENSION,
  POST_VIDEO_EXTENSIONS,
  POST_VIDEO_PUBLIC_PREFIX,
} from "@/config/posts";

const text = z.string().trim().min(1);

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Tags are lower-case Turkish words or kebab-case ids, e.g. "teknoloji" or "gunluk-hayat". */
const TAG_PATTERN = /^[a-zçğıöşü0-9]+(?:-[a-zçğıöşü0-9]+)*$/;

export const postSlugSchema = z
  .string()
  .regex(SLUG_PATTERN, "Slug yalnızca küçük harf, rakam ve tire içerebilir.");

const noParentDir = (value: string) => !value.includes("..");

/** An image under public/images/posts/ and what it shows, in words. `name` words the errors. */
function postImageSchema(name: string) {
  return z.strictObject({
    /** Path under public/, e.g. "/images/posts/yeni-bir-baslangic.jpg". */
    src: z
      .string()
      .startsWith(
        POST_COVER_PUBLIC_PREFIX,
        `${name} yolu ${POST_COVER_PUBLIC_PREFIX} ile başlamalı.`,
      )
      .refine(noParentDir, `${name} yolu '..' içeremez.`)
      .refine(
        (value) =>
          POST_IMAGE_EXTENSIONS.some((extension) => value.toLowerCase().endsWith(extension)),
        `${name} ${POST_IMAGE_EXTENSIONS.join(", ")} olmalı.`,
      ),
    alt: text,
  });
}

export const postCoverSchema = postImageSchema("Kapak");

/** One extra photo shown below a post's cover; same rules as the cover. */
export const postGalleryImageSchema = postImageSchema("Fotoğraf");

/** A video post's video (docs/adr/0018): a file under public/ and what it shows, in words. */
export const postVideoSchema = z.strictObject({
  /** Path under public/, e.g. "/videos/posts/arkadaslarla-bir-gun.mp4". */
  src: z
    .string()
    .startsWith(POST_VIDEO_PUBLIC_PREFIX, `Video yolu ${POST_VIDEO_PUBLIC_PREFIX} ile başlamalı.`)
    .refine(noParentDir, "Video yolu '..' içeremez.")
    .refine(
      (value) => POST_VIDEO_EXTENSIONS.some((extension) => value.toLowerCase().endsWith(extension)),
      `Video ${POST_VIDEO_EXTENSIONS.join(" ya da ")} olmalı.`,
    ),
  /** The video's accessible name, e.g. "Arkadaşlarla sahilde bir gün". */
  label: text,
  /** Turkish captions as WebVTT beside the video, e.g. "/videos/posts/arkadaslarla-bir-gun.vtt". */
  captions: z
    .string()
    .startsWith(POST_VIDEO_PUBLIC_PREFIX, `Altyazı yolu ${POST_VIDEO_PUBLIC_PREFIX} ile başlamalı.`)
    .refine(noParentDir, "Altyazı yolu '..' içeremez.")
    .refine(
      (value) => value.toLowerCase().endsWith(POST_CAPTIONS_EXTENSION),
      "Altyazı .vtt olmalı.",
    )
    .optional(),
});

/**
 * Frontmatter of one `src/content/posts/<slug>.mdx` file. Unknown keys are an error. A post has a
 * cover, a video, or both: a video without a cover shows its first frame in its place.
 */
export const postFrontmatterSchema = z
  .strictObject({
    title: text.max(POST_LIMITS.titleMax),
    /** Publication date as `YYYY-MM-DD`. */
    date: z.iso.date(),
    excerpt: text.max(POST_LIMITS.excerptMax),
    cover: postCoverSchema.optional(),
    video: postVideoSchema.optional(),
    /** Extra photos shown below the cover on the post page only (card and room feed use the cover). */
    gallery: z
      .array(postGalleryImageSchema)
      .min(1)
      .max(POST_LIMITS.galleryMax)
      .refine(
        (images) => new Set(images.map((image) => image.src)).size === images.length,
        "Aynı fotoğraf iki kez eklenemez.",
      )
      .optional(),
    tags: z.array(z.string().regex(TAG_PATTERN).max(POST_LIMITS.tagMax)).max(POST_LIMITS.tagsMax),
    /** Drafts are visible in `next dev` only. */
    draft: z.boolean().default(false),
    /** Pinned posts come first in every list, before the date order. */
    pinned: z.boolean().default(false),
    /** Sample text: the page shows a visible "Yer tutucu" badge until real content replaces it. */
    placeholder: z.boolean().default(false),
  })
  .refine((post) => post.cover !== undefined || post.video !== undefined, {
    message: "Yazının bir kapağı ya da videosu olmalı.",
    path: ["cover"],
  });

export type PostFrontmatter = z.infer<typeof postFrontmatterSchema>;

/** A post as the pages use it. `source` is the full MDX file (frontmatter included). */
export interface Post extends PostFrontmatter {
  slug: string;
  source: string;
  readingMinutes: number;
}
