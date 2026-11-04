import { z } from "zod";

import { POST_COVER_PUBLIC_PREFIX, POST_LIMITS } from "@/config/posts";

const text = z.string().trim().min(1);

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Tags are lower-case Turkish words or kebab-case ids, e.g. "teknoloji" or "gunluk-hayat". */
const TAG_PATTERN = /^[a-zçğıöşü0-9]+(?:-[a-zçğıöşü0-9]+)*$/;

export const postSlugSchema = z
  .string()
  .regex(SLUG_PATTERN, "Slug yalnızca küçük harf, rakam ve tire içerebilir.");

/** Frontmatter of one `src/content/posts/<slug>.mdx` file. Unknown keys are an error. */
export const postFrontmatterSchema = z.strictObject({
  title: text.max(POST_LIMITS.titleMax),
  /** Publication date as `YYYY-MM-DD`. */
  date: z.iso.date(),
  excerpt: text.max(POST_LIMITS.excerptMax),
  cover: z.strictObject({
    /** Path under public/, e.g. "/images/posts/yeni-bir-baslangic.jpg". */
    src: z
      .string()
      .startsWith(POST_COVER_PUBLIC_PREFIX, `Kapak yolu ${POST_COVER_PUBLIC_PREFIX} ile başlamalı.`)
      .refine((value) => !value.includes(".."), "Kapak yolu '..' içeremez."),
    alt: text,
  }),
  tags: z.array(z.string().regex(TAG_PATTERN).max(POST_LIMITS.tagMax)).max(POST_LIMITS.tagsMax),
  /** Drafts are visible in `next dev` only. */
  draft: z.boolean().default(false),
  /** Sample text: the page shows a visible "Yer tutucu" badge until real content replaces it. */
  placeholder: z.boolean().default(false),
});

export type PostFrontmatter = z.infer<typeof postFrontmatterSchema>;

/** A post as the pages use it. `source` is the full MDX file (frontmatter included). */
export interface Post extends PostFrontmatter {
  slug: string;
  source: string;
  readingMinutes: number;
}
