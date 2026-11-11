import { describe, expect, it } from "vitest";

import { mailHref, telHref } from "./contactLinks";

describe("contact links", () => {
  it("builds a mailto address", () => {
    expect(mailHref("a@example.com")).toBe("mailto:a@example.com");
  });

  it("drops the spaces of a phone number", () => {
    expect(telHref("+90 541 821 3640")).toBe("tel:+905418213640");
  });
});
