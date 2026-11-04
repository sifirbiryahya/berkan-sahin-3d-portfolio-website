import { describe, expect, it } from "vitest";

import { formatLongDate } from "./formatDate";

describe("formatLongDate", () => {
  it("formats an ISO date in Turkish", () => {
    expect(formatLongDate("2025-04-12")).toBe("12 Nisan 2025");
    expect(formatLongDate("2025-03-08")).toBe("8 Mart 2025");
    expect(formatLongDate("2024-12-31")).toBe("31 Aralık 2024");
  });
});
