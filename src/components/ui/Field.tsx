import { useId, type ReactNode } from "react";

import { cx } from "@/lib/cx";

import { CircleAlert } from "./icons";

/** Visual style shared by Input, Select and Textarea. Error styling follows `aria-invalid`. */
export const CONTROL_STYLES =
  "block w-full rounded-md border border-control-border bg-surface-raised px-3 py-2 text-base text-foreground " +
  "transition-[border-color,box-shadow] duration-(--duration-base) ease-out-soft " +
  "hover:border-foreground-muted " +
  "focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring " +
  "aria-invalid:border-danger aria-invalid:hover:border-danger " +
  "disabled:cursor-not-allowed disabled:opacity-60";

export interface FieldProps {
  /** Visible label, always present (placeholders are not labels). */
  label: string;
  hint?: string | undefined;
  /** Error message. Also switches the control to the invalid state. */
  error?: string | undefined;
  required?: boolean | undefined;
  id?: string | undefined;
}

/** Joins aria-describedby id lists, dropping empty ones; undefined when nothing is left. */
export function joinIds(...lists: ReadonlyArray<string | undefined>): string | undefined {
  const joined = lists.filter(Boolean).join(" ");
  return joined === "" ? undefined : joined;
}

export interface FieldIds {
  readonly id: string;
  readonly hintId: string;
  readonly errorId: string;
  /** Value for the control's aria-describedby (hint and error, whichever exist). */
  readonly describedBy: string | undefined;
}

/** Stable ids that tie a control to its label, hint and error message. */
export function useFieldIds({
  id,
  hint,
  error,
}: Pick<FieldProps, "id" | "hint" | "error">): FieldIds {
  const generated = useId();
  const base = id ?? generated;
  const hintId = `${base}-hint`;
  const errorId = `${base}-error`;
  const ids = [hint ? hintId : null, error ? errorId : null].filter(Boolean);
  return { id: base, hintId, errorId, describedBy: ids.length > 0 ? ids.join(" ") : undefined };
}

interface FieldShellProps extends FieldProps {
  ids: FieldIds;
  className?: string | undefined;
  children: ReactNode;
}

/** Label + control slot + hint + error. The control itself is passed as `children`. */
export function FieldShell({
  label,
  hint,
  error,
  required,
  ids,
  className,
  children,
}: FieldShellProps) {
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={ids.id} className="text-sm font-medium text-foreground">
        {label}
        {/* The native `required` attribute is what assistive tech announces; the star is visual. */}
        {required ? (
          <span aria-hidden className="ml-1 text-secondary">
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint ? (
        <p id={ids.hintId} className="text-sm text-foreground-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={ids.errorId} role="alert" className="flex items-start gap-1.5 text-sm text-danger">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {error}
        </p>
      ) : null}
    </div>
  );
}
