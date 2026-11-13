"use client";

import { POST_CAPTIONS, POST_VIDEO_FIRST_FRAME_FRAGMENT } from "@/config/posts";
import type { Post } from "@/content/postSchema";

export interface PostVideoProps {
  video: NonNullable<Post["video"]>;
  /** The chosen cover, shown until the video plays; without one the video's first frame is. */
  poster?: string | undefined;
  className?: string;
}

/**
 * A video post's video on its page (docs/adr/0018): the browser's own controls (keyboard and
 * screen reader friendly), nothing loaded but its metadata until it is played, never autoplayed.
 * Its Turkish captions are offered when the post has them (src/content/README.md asks for them).
 */
export function PostVideo({ video, poster, className }: PostVideoProps) {
  return (
    // Captions are per post and optional in the content model; the track is there when they are.
    // eslint-disable-next-line jsx-a11y/media-has-caption
    <video
      controls
      playsInline
      preload="metadata"
      poster={poster}
      src={poster === undefined ? `${video.src}${POST_VIDEO_FIRST_FRAME_FRAGMENT}` : video.src}
      aria-label={video.label}
      className={className}
    >
      {video.captions !== undefined ? (
        <track
          kind="captions"
          src={video.captions}
          srcLang={POST_CAPTIONS.srcLang}
          label={POST_CAPTIONS.label}
          default
        />
      ) : null}
    </video>
  );
}
