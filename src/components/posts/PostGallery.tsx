import Image from "next/image";

import { POST_GALLERY, POSTS_TEXT } from "@/config/posts";
import type { Post } from "@/content/postSchema";

export interface PostGalleryProps {
  images: NonNullable<Post["gallery"]>;
  className?: string;
}

/**
 * The extra photos of a post, below its cover on the post page (docs/adr/0018). A labelled list of
 * figures; they load lazily because the cover stays the page's largest contentful paint.
 */
export function PostGallery({ images, className }: PostGalleryProps) {
  return (
    // role="list": Safari drops list semantics from a <ul> whose bullets the CSS reset removed.
    // eslint-disable-next-line jsx-a11y/no-redundant-roles
    <ul role="list" aria-label={POSTS_TEXT.galleryLabel} className={className}>
      {images.map((image) => (
        <li key={image.src}>
          <figure>
            <Image
              src={image.src}
              alt={image.alt}
              width={POST_GALLERY.width}
              height={POST_GALLERY.height}
              sizes={POST_GALLERY.sizes}
              loading="lazy"
              className="aspect-video w-full max-w-prose rounded-xl object-cover"
            />
          </figure>
        </li>
      ))}
    </ul>
  );
}
