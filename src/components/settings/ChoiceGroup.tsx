"use client";

import { useId } from "react";

import type { Choice } from "@/config/settings";

export interface ChoiceGroupProps<T extends string> {
  legend: string;
  help: string;
  choices: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
}

/**
 * One choice out of a few: native radio buttons in a fieldset, drawn as a row of buttons. The
 * browser gives the keyboard behaviour (Tab into the group, arrows move and select); the visible
 * state is on the label that follows the hidden radio (`peer`), the focus ring included.
 */
export function ChoiceGroup<T extends string>({
  legend,
  help,
  choices,
  value,
  onChange,
}: ChoiceGroupProps<T>) {
  const name = useId();
  const helpId = `${name}-help`;
  return (
    <fieldset aria-describedby={helpId} className="min-w-0">
      <legend className="font-medium text-foreground">{legend}</legend>
      <p id={helpId} className="mt-1 text-sm text-foreground-muted">
        {help}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 min-[30rem]:flex min-[30rem]:flex-wrap">
        {choices.map((choice) => (
          <label key={choice.value} className="relative flex min-w-0 min-[30rem]:flex-1">
            <input
              type="radio"
              name={name}
              value={choice.value}
              aria-label={choice.label}
              checked={choice.value === value}
              onChange={() => onChange(choice.value)}
              className="peer sr-only"
            />
            <span className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg border border-control-border bg-surface px-3 py-2 text-center text-sm font-medium text-foreground transition-[background-color,border-color,color] duration-(--duration-base) ease-out-soft peer-checked:border-secondary peer-checked:bg-secondary peer-checked:text-on-secondary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring hover:border-secondary">
              {choice.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
