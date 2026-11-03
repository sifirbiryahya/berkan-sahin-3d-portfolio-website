import type { SVGProps } from "react";

export interface CompassLogoProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  /**
   * Accessible name. Leave it out when the logo sits next to the site name (decorative);
   * pass it when the logo stands alone.
   */
  title?: string;
}

/**
 * Compass rose, single colour: everything is drawn with `currentColor`, so the colour comes
 * from the text colour of the parent (e.g. `text-secondary`). Size it with `size-*` classes.
 */
export function CompassLogo({ title, ...rest }: CompassLogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {/* Outer ring and a dotted bearing ring. */}
      <circle cx="32" cy="32" r="30" stroke="currentColor" strokeWidth="2" />
      <circle
        cx="32"
        cy="32"
        r="25.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="0.1 4"
        strokeLinecap="round"
      />
      {/* Intercardinal points (NE, SE, SW, NW), drawn smaller and softer. */}
      <path
        d="M32 12 34.2 29.8 52 32 34.2 34.2 32 52 29.8 34.2 12 32 29.8 29.8Z"
        transform="rotate(45 32 32)"
        fill="currentColor"
        fillOpacity="0.55"
      />
      {/* Cardinal points; north is the longest. */}
      <path
        d="M32 3 35.6 28.4 59 32 35.6 35.6 32 61 28.4 35.6 5 32 28.4 28.4Z"
        fill="currentColor"
      />
    </svg>
  );
}
