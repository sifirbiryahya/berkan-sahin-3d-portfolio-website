import Image from "next/image";

import { INTERIOR_BACKDROPS } from "@/config/interiors";
import type { HouseId } from "@/config/routes";

export interface InteriorBackdropProps {
  house: HouseId;
}

/**
 * Full-screen room image with a dark gradient on top (readable text, sidebar contrast).
 * Decorative: empty alt, hidden from assistive technology. `priority` because it is the LCP image.
 */
export function InteriorBackdrop({ house }: InteriorBackdropProps) {
  return (
    <div aria-hidden className="fixed inset-0 z-(--z-base)">
      <Image
        src={INTERIOR_BACKDROPS[house]}
        alt=""
        fill
        priority
        placeholder="blur"
        sizes="100vw"
        className="object-cover"
      />
      <div className="absolute inset-0 bg-linear-to-r from-background/80 via-background/30 to-transparent" />
      <div className="absolute inset-0 bg-linear-to-t from-background/50 via-transparent to-background/20" />
    </div>
  );
}
