import type { ComponentPropsWithRef } from "react";

import { cx } from "@/lib/cx";

import type { LucideIcon } from "./icons";

export interface IconButtonProps extends Omit<ComponentPropsWithRef<"button">, "children"> {
  /** Accessible name. Required: an icon alone says nothing to a screen reader. */
  label: string;
  icon: LucideIcon;
  /** Toggle state (e.g. the current page). Sets aria-pressed and the filled look. */
  pressed?: boolean;
}

const STYLES =
  "inline-grid size-11 place-items-center rounded-full border border-secondary/40 text-secondary " +
  "transition-[background-color,border-color,color] duration-(--duration-base) ease-out-soft " +
  "hover:border-secondary hover:bg-secondary/10 active:bg-secondary/20 " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring " +
  "disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:border-secondary aria-pressed:bg-secondary/15";

export function IconButton({
  label,
  icon: Icon,
  pressed,
  type = "button",
  className,
  ...rest
}: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      className={cx(STYLES, className)}
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}
