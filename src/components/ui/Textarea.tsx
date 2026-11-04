import type { ComponentPropsWithRef } from "react";

import { cx } from "@/lib/cx";

import { controlStyles, FieldShell, joinIds, useFieldIds, type FieldProps } from "./Field";

export interface TextareaProps
  extends Omit<ComponentPropsWithRef<"textarea">, "id" | "required">, FieldProps {
  className?: string | undefined;
  textareaClassName?: string | undefined;
}

export function Textarea({
  label,
  hint,
  error,
  required,
  id,
  tone,
  className,
  textareaClassName,
  rows = 5,
  "aria-describedby": describedByProp,
  ...rest
}: TextareaProps) {
  const ids = useFieldIds({ id, hint, error });

  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      tone={tone}
      ids={ids}
      className={className}
    >
      <textarea
        {...rest}
        id={ids.id}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={joinIds(describedByProp, ids.describedBy)}
        className={cx(controlStyles(tone), "min-h-28 resize-y", textareaClassName)}
      />
    </FieldShell>
  );
}
