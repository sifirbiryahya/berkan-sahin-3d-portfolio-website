const LOCALE = "tr-TR";

const longDate = new Intl.DateTimeFormat(LOCALE, { dateStyle: "long", timeZone: "UTC" });

/**
 * Formats an ISO calendar date (`YYYY-MM-DD`) as "12 Nisan 2025". UTC is pinned so the day never
 * shifts with the server's or the reader's time zone.
 */
export function formatLongDate(isoDate: string): string {
  return longDate.format(new Date(`${isoDate}T00:00:00Z`));
}
