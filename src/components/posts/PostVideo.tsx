"use client";

import { useEffect, useId } from "react";

import { POST_CAPTIONS, POST_VIDEO_FIRST_FRAME_FRAGMENT } from "@/config/posts";
import type { Post } from "@/content/postSchema";
import { useMusicStore } from "@/store/music";

export interface PostVideoProps {
  video: NonNullable<Post["video"]>;
  /** The chosen cover, shown until the video plays; without one the video's first frame is. */
  poster?: string | undefined;
  className?: string;
}

/**
 * A video post's video on its page (docs/adr/0018): the browser's own controls (keyboard and
 * screen reader friendly), never autoplayed, and nothing loaded until it is played but, when the
 * post has no cover, enough to show its first frame.
 * Its Turkish captions are offered when the post has them (src/content/README.md asks for them).
 * While it plays, the background music rests, and comes back when it pauses, ends or is left.
 */
export function PostVideo({ video, poster, className }: PostVideoProps) {
  const holder = `post-video-${useId()}`;
  const { duck, unduck } = useMusicStore.getState();
  useEffect(() => () => useMusicStore.getState().unduck(holder), [holder]);

  return (
    // Captions are per post and optional in the content model; the track is there when they are.
    // eslint-disable-next-line jsx-a11y/media-has-caption
    <video
      controls
      playsInline
      // With a cover there is nothing to show from the file before Play: load none of it.
      preload={poster === undefined ? "metadata" : "none"}
      poster={poster}
      src={poster === undefined ? `${video.src}${POST_VIDEO_FIRST_FRAME_FRAGMENT}` : video.src}
      aria-label={video.label}
      className={className}
      onPlay={() => duck(holder)}
      onPause={() => unduck(holder)}
      onEnded={() => unduck(holder)}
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
