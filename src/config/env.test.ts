import { describe, expect, it } from "vitest";

import { DEFAULT_SITE_URL, parseEnv } from "./env";

describe("parseEnv", () => {
  it("accepts a valid https site URL", () => {
    expect(parseEnv({ NEXT_PUBLIC_SITE_URL: "https://example.com" })).toEqual({
      NEXT_PUBLIC_SITE_URL: "https://example.com",
    });
  });

  it("falls back to the default site URL when the variable is missing", () => {
    expect(parseEnv({}).NEXT_PUBLIC_SITE_URL).toBe(DEFAULT_SITE_URL);
  });

  it("rejects a value that is not a URL", () => {
    expect(() => parseEnv({ NEXT_PUBLIC_SITE_URL: "not-a-url" })).toThrow(
      /Invalid environment variables/,
    );
  });

  it("rejects non-http(s) protocols", () => {
    expect(() => parseEnv({ NEXT_PUBLIC_SITE_URL: "javascript:alert(1)" })).toThrow(
      /Invalid environment variables/,
    );
  });

  it("rejects an empty string instead of silently using the default", () => {
    expect(() => parseEnv({ NEXT_PUBLIC_SITE_URL: "" })).toThrow(/Invalid environment variables/);
  });

  describe("on the live Vercel deployment", () => {
    it("fails when the site URL is missing instead of using localhost", () => {
      expect(() => parseEnv({ VERCEL_ENV: "production" })).toThrow(/NEXT_PUBLIC_SITE_URL/);
    });

    it("fails on a plain http address", () => {
      expect(() =>
        parseEnv({ VERCEL_ENV: "production", NEXT_PUBLIC_SITE_URL: "http://example.com" }),
      ).toThrow(/https/);
    });

    it("accepts its https address", () => {
      expect(
        parseEnv({ VERCEL_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://example.vercel.app" }),
      ).toEqual({ NEXT_PUBLIC_SITE_URL: "https://example.vercel.app" });
    });

    it("uses the production domain Vercel provides when the address is not set", () => {
      expect(
        parseEnv({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "name.vercel.app" }),
      ).toEqual({ NEXT_PUBLIC_SITE_URL: "https://name.vercel.app" });
    });

    it("prefers an address set by hand over the Vercel domain", () => {
      expect(
        parseEnv({
          VERCEL_ENV: "production",
          NEXT_PUBLIC_SITE_URL: "https://own.example",
          VERCEL_PROJECT_PRODUCTION_URL: "name.vercel.app",
        }).NEXT_PUBLIC_SITE_URL,
      ).toBe("https://own.example");
    });

    it("leaves preview deployments free to use the default", () => {
      expect(parseEnv({ VERCEL_ENV: "preview" }).NEXT_PUBLIC_SITE_URL).toBe(DEFAULT_SITE_URL);
    });
  });
});
