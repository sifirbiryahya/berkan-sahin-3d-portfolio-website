import type { StaticImageData } from "next/image";

import aboutBackdrop from "../../public/images/interiors/about.webp";
import contactBackdrop from "../../public/images/interiors/contact.webp";
import cvBackdrop from "../../public/images/interiors/cv.webp";
import postsBackdrop from "../../public/images/interiors/posts.webp";
import aboutPortrait from "../../public/images/about/portrait.jpg";

import type { HouseId } from "./routes";

/**
 * Full-screen background of each interior page (rendered from code by `npm run images:interiors`;
 * to use real artwork, copy a .webp over the file in public/images/interiors/ with the same name).
 * Width, height and the blur preview are derived from the file at build time (see
 * public/images/interiors/README.md).
 */
export const INTERIOR_BACKDROPS: Record<HouseId, StaticImageData> = {
  about: aboutBackdrop,
  cv: cvBackdrop,
  posts: postsBackdrop,
  contact: contactBackdrop,
};

/**
 * Where the lit window is in each room image, as a share of its width (percent). On a portrait
 * screen the 16:9 image is cropped to a narrow slice (object-fit: cover): the slice is centred on
 * this point, so the window (the light of the room) stays in view instead of the dark left wall.
 * The values are where the first window's centre lands in each render (its projection through the preset's camera: `projectToScreen` of the window's middle, as a share of the width); update them with a new image or a moved window.
 */
export const INTERIOR_BACKDROP_FOCUS_PERCENT: Record<HouseId, number> = {
  about: 66,
  cv: 55,
  posts: 88,
  contact: 63,
};

/** `sizes` of the backdrop: on a portrait screen the image is as wide as the screen is tall (16:9 cover). */
export const INTERIOR_BACKDROP_SIZES = "(orientation: portrait) 178vh, 100vw";

/** Photo in the polaroid on /hakkimda (public/images/about/portrait.jpg, 4:5). */
export const ABOUT_PORTRAIT: StaticImageData = aboutPortrait;
