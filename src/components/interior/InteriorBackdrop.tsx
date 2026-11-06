import Image from "next/image";
import type { CSSProperties } from "react";

import {
  INTERIOR_BACKDROPS,
  INTERIOR_BACKDROP_FOCUS_PERCENT,
  INTERIOR_BACKDROP_SIZES,
} from "@/config/interiors";
import type { HouseId } from "@/config/routes";

export interface InteriorBackdropProps {
  house: HouseId;
}

/**
 * Full-screen room image with a dark gradient on top (readable text, sidebar contrast).
 * Decorative: empty alt, hidden from assistive technology. `priority` because it is the LCP image.
 * On a portrait screen the image is cropped to a narrow slice: the slice is centred on the lit
 * window of that room (INTERIOR_BACKDROP_FOCUS_PERCENT), and `sizes` asks for a resolution that
 * matches the crop (a single priority image, no second one).
 */
export function InteriorBackdrop({ house }: InteriorBackdropProps) {
  return (
    <div
      aria-hidden
      className="fixed inset-0 z-(--z-base)"
      // A custom property is not part of CSSProperties; the class below reads it on portrait screens.
      style={
        { "--backdrop-focus": `${INTERIOR_BACKDROP_FOCUS_PERCENT[house]}% 50%` } as CSSProperties
      }
    >
      <Image
        src={INTERIOR_BACKDROPS[house]}
        alt=""
        fill
        priority
        placeholder="blur"
        sizes={INTERIOR_BACKDROP_SIZES}
        className="object-cover portrait:object-(--backdrop-focus)"
      />
      <div className="absolute inset-0 bg-linear-to-r from-background/80 via-background/30 to-transparent" />
      <div className="absolute inset-0 bg-linear-to-t from-background/50 via-transparent to-background/20" />
    </div>
  );
}
