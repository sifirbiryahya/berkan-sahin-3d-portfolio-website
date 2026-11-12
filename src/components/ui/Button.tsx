"use client";

// Client component: the loading state needs a click handler that blocks activation, and server
// components cannot define handlers. It is still server-rendered, as every client component is.
import type { ComponentPropsWithRef, MouseEvent, ReactNode } from "react";

import { UI_TEXT } from "@/config/ui";

import { buttonStyles, type ButtonSize, type ButtonVariant } from "./buttonStyles";
import { LoaderCircle } from "./icons";

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Icon before the label (decorative; the label names the button). */
  leadingIcon?: ReactNode;
  /** Icon after the label, e.g. an arrow. */
  trailingIcon?: ReactNode;
  /** Shows a spinner and blocks activation. Stays focusable so keyboard users do not lose place. */
  loading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  leadingIcon,
  trailingIcon,
  loading = false,
  type = "button",
  className,
  children,
  onClick,
  ...rest
}: ButtonProps) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (loading) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  return (
    <button
      {...rest}
      type={type}
      className={buttonStyles({ variant, size, className })}
      aria-busy={loading || undefined}
      // Loading blocks activation; otherwise the caller may mark the button unavailable itself.
      aria-disabled={loading || rest["aria-disabled"] || undefined}
      onClick={handleClick}
    >
      {loading ? (
        <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
      ) : (
        leadingIcon
      )}
      {children}
      {loading ? <span className="sr-only">, {UI_TEXT.loading}</span> : null}
      {trailingIcon}
    </button>
  );
}
