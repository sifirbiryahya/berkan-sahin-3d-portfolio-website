import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { buttonStyles, type ButtonSize, type ButtonVariant } from "./buttonStyles";

export interface ButtonLinkProps extends ComponentProps<typeof Link> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

/** An internal link styled as a button. Use it for navigation; use Button for actions. */
export function ButtonLink({
  variant = "primary",
  size = "md",
  leadingIcon,
  trailingIcon,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link {...rest} className={buttonStyles({ variant, size, className })}>
      {leadingIcon}
      {children}
      {trailingIcon}
    </Link>
  );
}
