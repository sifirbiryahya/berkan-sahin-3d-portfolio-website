import { SITE } from "@/config/site";
import { cx } from "@/lib/cx";

import { CompassLogo } from "./CompassLogo";

export interface BrandLockupProps {
  /** Hide the "Kişisel Web Sitesi" line where space is tight (e.g. mobile header). */
  showTagline?: boolean;
  className?: string | undefined;
}

/** Compass + "Berkan Şahin" (Playfair) + "Kişisel Web Sitesi" (Inter). Text comes from SITE. */
export function BrandLockup({ showTagline = true, className }: BrandLockupProps) {
  return (
    <span className={cx("inline-flex items-center gap-3", className)}>
      <CompassLogo className="size-11 shrink-0 text-secondary" />
      <span className="flex flex-col leading-tight">
        <span className="font-serif text-2xl font-semibold text-secondary">{SITE.name}</span>
        {showTagline ? <span className="text-sm text-foreground">{SITE.tagline}</span> : null}
      </span>
    </span>
  );
}
