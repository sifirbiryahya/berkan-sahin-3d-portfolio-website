"use client";

import { useId } from "react";

export interface SwitchFieldProps {
  label: string;
  help: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/**
 * An on/off setting: a native checkbox with `role="switch"` (Space toggles it), named by its label
 * and described by the help text. The track and the thumb are drawn by the sibling span (`peer`).
 */
export function SwitchField({ label, help, checked, onChange }: SwitchFieldProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const helpId = `${id}-help`;
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span className="min-w-0">
        <span id={labelId} className="block font-medium text-foreground">
          {label}
        </span>
        <span id={helpId} className="mt-1 block text-sm text-foreground-muted">
          {help}
        </span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        aria-labelledby={labelId}
        aria-describedby={helpId}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="mt-0.5 flex h-7 w-12 shrink-0 items-center rounded-full border border-control-border bg-surface-raised px-0.5 transition-[background-color,border-color] duration-(--duration-base) ease-out-soft peer-checked:border-secondary peer-checked:bg-secondary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-checked:[&>span]:translate-x-5 peer-checked:[&>span]:bg-background"
      >
        <span className="size-5 rounded-full bg-foreground-muted transition-[transform,background-color] duration-(--duration-base) ease-out-soft" />
      </span>
    </label>
  );
}
