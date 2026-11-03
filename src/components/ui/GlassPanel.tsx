import type { ComponentPropsWithoutRef, ElementType } from "react";

import { cx } from "@/lib/cx";

type GlassPanelElement = Extract<ElementType, "div" | "section" | "aside" | "nav" | "article">;
type GlassPanelPadding = "none" | "md" | "lg";

const PADDING: Record<GlassPanelPadding, string> = {
  none: "",
  md: "p-4 sm:p-6",
  lg: "p-6 sm:p-8",
};

export interface GlassPanelProps extends ComponentPropsWithoutRef<"div"> {
  /** Landmark or grouping element to render. Defaults to a plain div. */
  as?: GlassPanelElement;
  padding?: GlassPanelPadding;
}

/**
 * Dark translucent panel with a blurred backdrop. The scrim opacity is a token chosen so text
 * stays readable even over a bright background (see tokens.css, contrast tests).
 */
export function GlassPanel({
  as: Element = "div",
  padding = "md",
  className,
  ...rest
}: GlassPanelProps) {
  return (
    <Element {...rest} className={cx("rounded-xl glass-surface", PADDING[padding], className)} />
  );
}
