import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { CanvasTexture, SRGBColorSpace, type Texture } from "three";

import type { ProjectionScreen as ScreenSpec } from "@/config/interiorRooms";
import { QUALITY, type QualityTier } from "@/config/quality";
import { ROOM_FEED } from "@/config/roomScreen";
import { MAX_FRAME_DT_S } from "@/config/scene";
import type { Vec3 } from "@/lib/geometry";
import type { FeedProjection } from "@/lib/projection";
import { useRoomStore } from "@/store/room";

import { useReducedMotion } from "../core/useReducedMotion";
import { layoutFeed, type FeedLayout } from "./feedLayout";
import { repaintFeedTexture, type FeedCovers } from "./feedPaint";
import {
  easeFeedView,
  feedGeometry,
  layOutFeedView,
  settleFeedView,
  stepFeedView,
  type FeedView,
} from "./feedScroll";
import { ProjectedPicture } from "./ProjectionScreen";
import { WallDisplay } from "./WallDisplay";
import { canvasMeasure, fontsToLoad, readScreenFonts } from "./screenPaint";
import { captureVideoFrame } from "./videoFrame";

type Cover = FeedCovers extends ReadonlyMap<string, infer C> ? C : never;

export interface FeedScreenProps {
  screen: ScreenSpec;
  feed: FeedProjection;
  tier: QualityTier;
  lens: Vec3 | null;
  /** Shared with the pointer, which scrolls and clicks it. */
  view: FeedView;
}

/** Tells the room machine which post is selected (the toolbar's "open" and the announcement). */
function reportSelection(layout: FeedLayout, selected: number): void {
  const box = layout.boxes[selected];
  useRoomStore.getState().dispatch({
    type: "FEED_CHANGED",
    feed:
      box === undefined
        ? null
        : { index: selected, count: layout.boxes.length, slug: box.slug, title: box.title },
  });
}

/**
 * The posts' feed on the wall display of the posts room (docs/adr/0015, docs/adr/0018): the posts
 * under each other, a card at a time, scrolled by the wheel, a drag or Page Up / Page Down and
 * settling on the nearest post when it comes to rest, the selected post framed. The feed
 * is laid out once (again when the site's fonts arrive) as one long column; the picture is a
 * window onto it, drawn again only when the scroll, the selection or a cover changes, so the
 * texture stays the size of the picture however many posts there are.
 */
export function FeedScreen({ screen, feed, tier, lens, view }: FeedScreenProps) {
  const gl = useThree((state) => state.gl);
  const reducedMotion = useReducedMotion();
  const width = Math.min(ROOM_FEED.textureWidth[tier], gl.capabilities.maxTextureSize);
  const anisotropy = Math.min(QUALITY[tier].anisotropy, gl.capabilities.getMaxAnisotropy());
  // Bumped when the fonts arrive: the lines wrap by the font's widths, so the feed is laid out again.
  const [fontsVersion, setFontsVersion] = useState(0);

  const picture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.round(width / ROOM_FEED.aspect);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    return { canvas, texture, context: canvas.getContext("2d") };
  }, [width, anisotropy]);

  // The site's font families, read again once the fonts have arrived (the lines wrap by them).
  const fonts = useMemo(
    () => ({ version: fontsVersion, families: readScreenFonts() }),
    [fontsVersion],
  );
  const layout = useMemo((): FeedLayout | null => {
    const { context } = picture;
    if (context === null) return null;
    return layoutFeed(feed, width, canvasMeasure(context, fonts.families));
  }, [feed, width, picture, fonts]);

  const covers = useRef(new Map<string, Cover>());
  const dirty = useRef(true);
  // What the texture shows: the scroll in whole pixels (the last frames of an ease move less than
  // one and are not drawn again), the selection, and which texture it was drawn into.
  const painted = useRef<{ offsetPx: number; selected: number; texture: Texture | null }>({
    offsetPx: Number.NaN,
    selected: Number.NaN,
    texture: null,
  });
  const lastRequest = useRef(useRoomStore.getState().feedRequest?.id ?? 0);

  // The layout's geometry for the pointer and the scroll, the same post selected as before.
  useEffect(() => {
    if (layout === null) return;
    layOutFeedView(view, feedGeometry(layout));
    dirty.current = true;
    reportSelection(layout, view.scroll.selected);
  }, [layout, view]);

  // The covers: same-origin pictures (they do not taint the canvas), drawn as each one arrives; a
  // video post without a cover gets its video's first frame instead (docs/adr/0018).
  useEffect(() => {
    let alive = true;
    const cancels: (() => void)[] = [];
    const arrive = (src: string, cover: Cover) => {
      if (!alive) return;
      covers.current.set(src, cover);
      dirty.current = true;
    };
    for (const item of feed.items) {
      if (item.coverSrc !== null) {
        const src = item.coverSrc;
        if (covers.current.has(src)) continue;
        const image = new Image();
        image.decoding = "async";
        image.onload = () => arrive(src, image);
        image.src = src;
      } else if (item.videoSrc !== null) {
        const src = item.videoSrc;
        if (covers.current.has(src)) continue;
        const request = captureVideoFrame(src);
        cancels.push(request.cancel);
        void request.frame.then((frame) => {
          if (frame !== null) arrive(src, frame);
        });
      }
    }
    return () => {
      alive = false;
      for (const cancel of cancels) cancel();
    };
  }, [feed]);

  // The site's fonts: if they were not ready for the first layout, lay out again once they are.
  useEffect(() => {
    if (layout === null || fonts.version > 0) return undefined;
    let alive = true;
    const wanted = fontsToLoad(layout.ops, fonts.families);
    if (!wanted.every((font) => document.fonts.check(font))) {
      void Promise.all(wanted.map((font) => document.fonts.load(font)))
        .then(() => {
          if (alive) setFontsVersion((version) => version + 1);
        })
        .catch(() => undefined);
    }
    return () => {
      alive = false;
    };
  }, [layout, fonts]);

  // Frees the GPU copy; the object stays usable if the effect runs again (StrictMode).
  useEffect(() => () => picture.texture.dispose(), [picture]);
  // The room is left: forget the feed (another visit starts at the top).
  useEffect(
    () => () => {
      useRoomStore.getState().dispatch({ type: "FEED_CHANGED", feed: null });
    },
    [],
  );

  useFrame((_, delta) => {
    const { context } = picture;
    if (layout === null || context === null || view.geometry === null) return;
    // A toolbar step (or Page Up / Page Down): select the post before or after the selected one.
    const request = useRoomStore.getState().feedRequest;
    if (request !== null && request.id !== lastRequest.current) {
      lastRequest.current = request.id;
      stepFeedView(view, request.delta);
    }
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    // A free scroll that has come to rest settles on the nearest post, like a phone's reels.
    settleFeedView(view, dt);
    const offset = easeFeedView(view, dt, reducedMotion);
    // Whole pixels: the text stays crisp and a sub-pixel step is not worth an upload.
    const offsetPx = Math.round(offset * width);
    const { selected } = view.scroll;
    const shown = painted.current;
    if (selected !== shown.selected) reportSelection(layout, selected);
    if (
      !dirty.current &&
      offsetPx === shown.offsetPx &&
      selected === shown.selected &&
      shown.texture === picture.texture
    ) {
      return;
    }
    repaintFeedTexture(
      picture.texture,
      context,
      layout,
      offsetPx,
      selected,
      covers.current,
      fonts.families,
    );
    shown.offsetPx = offsetPx;
    shown.selected = selected;
    shown.texture = picture.texture;
    dirty.current = false;
  });

  return screen.look === "display" ? (
    <WallDisplay screen={screen} texture={picture.texture} />
  ) : (
    <ProjectedPicture screen={screen} texture={picture.texture} lens={lens} />
  );
}
