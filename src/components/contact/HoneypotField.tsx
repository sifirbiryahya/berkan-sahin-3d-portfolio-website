import { HONEYPOT_FIELD } from "@/config/contact";

export interface HoneypotFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

/**
 * Bot trap. People never see it: it is moved off screen (not `display: none`, which many bots
 * skip), hidden from assistive technology, out of the tab order and excluded from autofill.
 * The server drops any submission where it is filled.
 */
export function HoneypotField({ label, value, onChange }: HoneypotFieldProps) {
  return (
    <div aria-hidden className="absolute left-[-9999px] h-px w-px overflow-hidden">
      <input
        type="text"
        name={HONEYPOT_FIELD}
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        tabIndex={-1}
        autoComplete="off"
      />
    </div>
  );
}
