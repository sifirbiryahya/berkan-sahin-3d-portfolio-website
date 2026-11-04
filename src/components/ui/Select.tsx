import type { ComponentPropsWithRef } from "react";

import { cx } from "@/lib/cx";

import { controlStyles, FieldShell, joinIds, useFieldIds, type FieldProps } from "./Field";
import { ChevronDown } from "./icons";

export interface SelectProps
  extends Omit<ComponentPropsWithRef<"select">, "id" | "required">, FieldProps {
  className?: string | undefined;
  selectClassName?: string | undefined;
}

/** Native `<select>` (best keyboard, screen-reader and mobile behaviour) with a custom chevron. */
export function Select({
  label,
  hint,
  error,
  required,
  id,
  tone = "dark",
  className,
  selectClassName,
  children,
  "aria-describedby": describedByProp,
  ...rest
}: SelectProps) {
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
      <div className="relative">
        <select
          {...rest}
          id={ids.id}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={joinIds(describedByProp, ids.describedBy)}
          className={cx(controlStyles(tone), "min-h-11 appearance-none pr-10", selectClassName)}
        >
          {children}
        </select>
        <ChevronDown
          className={cx(
            "pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2",
            tone === "parchment" ? "text-ink-muted" : "text-foreground-muted",
          )}
          aria-hidden
        />
      </div>
    </FieldShell>
  );
}
