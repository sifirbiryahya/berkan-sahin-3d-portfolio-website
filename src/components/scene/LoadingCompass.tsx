import { CompassLogo } from "@/components/brand/CompassLogo";
import { needleAngleDeg } from "@/lib/loadingDisplay";

export interface LoadingCompassProps {
  /** The displayed percentage, 0..100 (the needle swings from off north to north as it grows). */
  percent: number;
  /** Reduced motion: the needle rests on north whatever the percentage. */
  still: boolean;
  /** On the warm door light the needle tip must be dark to show. */
  overLight?: boolean;
}

/**
 * The brand compass as a dial with a needle on top that swings to north while the scene loads.
 * Decorative: the progress is announced as text next to it.
 */
export function LoadingCompass({ percent, still, overLight = false }: LoadingCompassProps) {
  const angle = still ? 0 : needleAngleDeg(percent);
  return (
    <div aria-hidden className="relative size-28 sm:size-32">
      <CompassLogo className="size-full opacity-50" />
      <svg viewBox="0 0 64 64" className="absolute inset-0 size-full" focusable="false">
        <g
          style={{ transform: `rotate(${angle}deg)`, transformOrigin: "32px 32px" }}
          data-testid="compass-needle"
        >
          <path
            d="M32 8 36 32 32 36 28 32Z"
            className={overLight ? "fill-background" : "fill-foreground"}
          />
          <path d="M32 56 36 32 32 28 28 32Z" className="fill-current opacity-70" />
          <circle
            cx="32"
            cy="32"
            r="2.4"
            className="fill-background stroke-current"
            strokeWidth="1"
          />
        </g>
      </svg>
    </div>
  );
}
