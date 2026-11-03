import { PERCENT_MAX } from "@/config/ui";
import { cx } from "@/lib/cx";

export interface ProgressBarProps {
  /** What is measured, e.g. "TypeScript". */
  label: string;
  value: number;
  /** Upper bound of `value`. Defaults to 100, so `value` reads as a percentage. */
  max?: number;
  className?: string | undefined;
}

/**
 * Skill bar. Screen readers get a native `<meter>` (name, value, range); sighted users get the
 * painted bar plus a visible percentage, so the level never depends on colour or length alone.
 */
export function ProgressBar({ label, value, max = PERCENT_MAX, className }: ProgressBarProps) {
  const safeMax = max > 0 ? max : PERCENT_MAX;
  const clamped = Number.isFinite(value) ? Math.min(Math.max(value, 0), safeMax) : 0;
  const percent = Math.round((clamped / safeMax) * PERCENT_MAX);

  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <div aria-hidden className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-foreground">{label}</span>
        <span className="text-foreground-muted tabular-nums">%{percent}</span>
      </div>
      <meter
        className="sr-only"
        aria-label={label}
        aria-valuetext={`%${percent}`}
        min={0}
        max={safeMax}
        value={clamped}
      />
      <div
        aria-hidden
        className="h-2 overflow-hidden rounded-full bg-surface-raised forced-colors:border"
      >
        <div
          className="h-full rounded-full bg-secondary transition-[width] duration-(--duration-slow) ease-out-soft forced-colors:bg-[Highlight]"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
