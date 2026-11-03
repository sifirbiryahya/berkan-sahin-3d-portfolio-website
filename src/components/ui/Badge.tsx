import type { ComponentPropsWithoutRef } from "react";

import { cx } from "@/lib/cx";

export type BadgeVariant = "neutral" | "primary" | "secondary" | "accent" | "danger";

/** Every text/fill pair here is listed in config/contrast-pairs.ts and tested for AA. */
const VARIANTS: Record<BadgeVariant, string> = {
  neutral: "border border-border-strong bg-surface-raised text-foreground",
  primary: "border border-primary-400 bg-primary text-on-primary",
  secondary: "border border-secondary bg-secondary text-on-secondary",
  accent: "border border-accent bg-accent text-on-accent",
  danger: "border border-danger bg-danger-surface text-danger",
};

export interface BadgeProps extends ComponentPropsWithoutRef<"span"> {
  variant?: BadgeVariant;
}

export function Badge({ variant = "neutral", className, ...rest }: BadgeProps) {
  return (
    <span
      {...rest}
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        VARIANTS[variant],
        className,
      )}
    />
  );
}
