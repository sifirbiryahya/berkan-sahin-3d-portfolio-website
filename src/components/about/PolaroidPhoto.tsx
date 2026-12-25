import Image from "next/image";

import { ABOUT_PORTRAIT } from "@/config/interiors";
import { cx } from "@/lib/cx";

export interface PolaroidPhotoProps {
  alt: string;
  className?: string | undefined;
}

/** Framed, slightly tilted photo. The tilt is static, so it needs no reduced-motion handling. */
export function PolaroidPhoto({ alt, className }: PolaroidPhotoProps) {
  return (
    <figure
      className={cx(
        "w-48 max-w-[85%] rotate-3 rounded-sm bg-foreground p-3 pb-10 shadow-raised sm:w-56 lg:w-72",
        className,
      )}
    >
      <Image
        src={ABOUT_PORTRAIT}
        alt={alt}
        placeholder="blur"
        sizes="(min-width: 1024px) 18rem, 16rem"
        className="aspect-4/5 w-full object-cover"
      />
    </figure>
  );
}
