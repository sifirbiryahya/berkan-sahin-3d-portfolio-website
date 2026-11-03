/** Joins class names, skipping falsy values. Small stand-in for clsx (no extra dependency). */
export function cx(...parts: ReadonlyArray<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
