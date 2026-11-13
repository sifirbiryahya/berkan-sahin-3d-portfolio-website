"use client";

import { useId } from "react";

export interface RangeFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** What a screen reader says for a value ("%40"). */
  valueText: (value: number) => string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

/**
 * A setting on a scale: a native range input (the arrow keys move it by `step`, Home and End to the
 * ends), named by its label, its value shown beside it and read out as `valueText`.
 */
export function RangeField({
  label,
  value,
  min,
  max,
  step,
  valueText,
  disabled = false,
  onChange,
}: RangeFieldProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const text = valueText(value);
  return (
    <div className={disabled ? "opacity-60" : undefined}>
      <div className="flex items-baseline justify-between gap-4">
        <label id={labelId} htmlFor={id} className="font-medium text-foreground">
          {label}
        </label>
        {/* Shown, not announced: the slider says its value itself (aria-valuetext). */}
        <output htmlFor={id} aria-hidden className="text-sm text-foreground-muted tabular-nums">
          {text}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-labelledby={labelId}
        aria-valuetext={text}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-2 w-full cursor-pointer accent-secondary disabled:cursor-not-allowed"
      />
    </div>
  );
}
