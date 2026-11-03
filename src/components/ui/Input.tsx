import type { ComponentPropsWithRef } from "react";

import { cx } from "@/lib/cx";

import { CONTROL_STYLES, FieldShell, joinIds, useFieldIds, type FieldProps } from "./Field";

export interface InputProps
  extends Omit<ComponentPropsWithRef<"input">, "id" | "required">, FieldProps {
  /** Class for the outer wrapper (the control's own class goes in `inputClassName`). */
  className?: string | undefined;
  inputClassName?: string | undefined;
}

export function Input({
  label,
  hint,
  error,
  required,
  id,
  className,
  inputClassName,
  type = "text",
  "aria-describedby": describedByProp,
  ...rest
}: InputProps) {
  const ids = useFieldIds({ id, hint, error });

  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      ids={ids}
      className={className}
    >
      <input
        {...rest}
        id={ids.id}
        type={type}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={joinIds(describedByProp, ids.describedBy)}
        className={cx(CONTROL_STYLES, "min-h-11", inputClassName)}
      />
    </FieldShell>
  );
}
