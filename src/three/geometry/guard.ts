/** Narrow an optional value, failing loudly (the config tables are indexed with noUncheckedIndexedAccess). */
export function required<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) {
    throw new Error(`Missing ${what}`);
  }
  return value;
}
