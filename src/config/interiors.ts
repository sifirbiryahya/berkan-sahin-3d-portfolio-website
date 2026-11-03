import type { StaticImageData } from "next/image";

import aboutBackdrop from "../../public/images/interiors/about.jpg";
import contactBackdrop from "../../public/images/interiors/contact.jpg";
import cvBackdrop from "../../public/images/interiors/cv.jpg";
import postsBackdrop from "../../public/images/interiors/posts.jpg";
import aboutPortrait from "../../public/images/about/portrait.jpg";

import type { HouseId } from "./routes";

/**
 * Full-screen background of each interior page. To use real artwork, copy a file over the one in
 * public/images/interiors/ with the same name: width, height and the blur preview are derived
 * from the file at build time (see public/images/interiors/README.md).
 */
export const INTERIOR_BACKDROPS: Record<HouseId, StaticImageData> = {
  about: aboutBackdrop,
  cv: cvBackdrop,
  posts: postsBackdrop,
  contact: contactBackdrop,
};

/** Photo in the polaroid on /hakkimda (public/images/about/portrait.jpg, 4:5). */
export const ABOUT_PORTRAIT: StaticImageData = aboutPortrait;
