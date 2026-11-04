import { useId, type ReactNode } from "react";

import { cx } from "@/lib/cx";

import { CircleAlert } from "./icons";

/** `dark` is the default theme; `parchment` is for controls on the light paper of the contact form. */
export type FieldTone = "dark" | "parchment";

const CONTROL_BASE =
  "block w-full rounded-md border px-3 py-2 text-base " +
  "transition-[border-color,box-shadow] duration-(--duration-base) ease-out-soft " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 " +
  "disabled:cursor-not-allowed disabled:opacity-60";

/** Visual style shared by Input, Select and Textarea. Error styling follows `aria-invalid`. */
const CONTROL_TONES: Record<FieldTone, string> = {
  dark:
    "border-control-border bg-surface-raised text-foreground hover:border-foreground-muted " +
    "focus-visible:border-ring focus-visible:outline-ring " +
    "aria-invalid:border-danger aria-invalid:hover:border-danger",
  // The focus outline colour comes from the [data-surface="parchment"] rule in globals.css.
  parchment:
    "border-parchment-border bg-parchment-field text-ink placeholder:text-ink-muted placeholder:opacity-100 " +
    "hover:border-ink focus-visible:border-ink " +
    "aria-invalid:border-ink-danger aria-invalid:hover:border-ink-danger",
};

export function controlStyles(tone: FieldTone = "dark"): string {
  return cx(CONTROL_BASE, CONTROL_TONES[tone]);
}

const LABEL_TONES: Record<FieldTone, { label: string; hint: string; error: string; star: string }> =
  {
    dark: {
      label: "text-foreground",
      hint: "text-foreground-muted",
      error: "text-danger",
      star: "text-secondary",
    },
    parchment: {
      label: "text-ink",
      hint: "text-ink-muted",
      error: "text-ink-danger",
      star: "text-ink-danger",
    },
  };

export interface FieldProps {
  /** Visible label, always present (placeholders are not labels). */
  label: string;
  hint?: string | undefined;
  /** Error message. Also switches the control to the invalid state. */
  error?: string | undefined;
  required?: boolean | undefined;
  id?: string | undefined;
  /** Colour scheme of label, hint, error and control. */
  tone?: FieldTone | undefined;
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
  tone = "dark",
  ids,
  className,
  children,
}: FieldShellProps) {
  const colors = LABEL_TONES[tone];

  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={ids.id} className={cx("text-sm font-medium", colors.label)}>
        {label}
        {/* The native `required` attribute is what assistive tech announces; the star is visual. */}
        {required ? (
          <span aria-hidden className={cx("ml-1", colors.star)}>
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint ? (
        <p id={ids.hintId} className={cx("text-sm", colors.hint)}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          id={ids.errorId}
          role="alert"
          className={cx("flex items-start gap-1.5 text-sm", colors.error)}
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {error}
        </p>
      ) : null}
    </div>
  );
}
