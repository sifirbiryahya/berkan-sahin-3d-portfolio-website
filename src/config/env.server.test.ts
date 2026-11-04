import { describe, expect, it } from "vitest";

import { DEFAULT_FROM_EMAIL } from "./contact";
import { parseServerEnv } from "./env.server";

describe("parseServerEnv", () => {
  it("works with nothing set (a build needs no keys)", () => {
    expect(parseServerEnv({})).toEqual({
      RESEND_API_KEY: undefined,
      CONTACT_TO_EMAIL: undefined,
      CONTACT_FROM_EMAIL: DEFAULT_FROM_EMAIL,
      CONTACT_DELIVERY_MODE: undefined,
    });
  });

  it("treats empty values (KEY= in .env) as not set", () => {
    const env = parseServerEnv({
      RESEND_API_KEY: "",
      CONTACT_TO_EMAIL: "",
      CONTACT_FROM_EMAIL: "",
      CONTACT_DELIVERY_MODE: "",
    });

    expect(env.RESEND_API_KEY).toBeUndefined();
    expect(env.CONTACT_FROM_EMAIL).toBe(DEFAULT_FROM_EMAIL);
  });

  it("reads a full configuration", () => {
    const env = parseServerEnv({
      RESEND_API_KEY: "re_abc123",
      CONTACT_TO_EMAIL: "me@example.com",
      CONTACT_FROM_EMAIL: "Site <iletisim@example.com>",
      CONTACT_DELIVERY_MODE: "resend",
    });

    expect(env).toMatchObject({
      RESEND_API_KEY: "re_abc123",
      CONTACT_TO_EMAIL: "me@example.com",
      CONTACT_FROM_EMAIL: "Site <iletisim@example.com>",
      CONTACT_DELIVERY_MODE: "resend",
    });
  });

  it.each([
    ["RESEND_API_KEY", { RESEND_API_KEY: "sk_wrong_prefix" }],
    ["CONTACT_TO_EMAIL", { CONTACT_TO_EMAIL: "not-an-email" }],
    ["CONTACT_FROM_EMAIL", { CONTACT_FROM_EMAIL: "a@b.co\r\nBcc: x@y.co" }],
    ["CONTACT_DELIVERY_MODE", { CONTACT_DELIVERY_MODE: "smoke-signals" }],
  ])("rejects a bad %s and names only the variable", (name, source) => {
    const value = Object.values(source)[0] ?? "";

    expect(() => parseServerEnv(source)).toThrow(name);
    try {
      parseServerEnv(source);
    } catch (error) {
      expect(String(error)).not.toContain(value);
    }
  });
});
