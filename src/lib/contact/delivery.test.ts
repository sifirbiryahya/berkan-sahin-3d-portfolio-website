import { describe, expect, it } from "vitest";

import { resolveDeliveryMode } from "./delivery";

const configured = {
  RESEND_API_KEY: "re_test_123",
  CONTACT_TO_EMAIL: "me@example.com",
  CONTACT_DELIVERY_MODE: undefined,
} as const;
const unconfigured = {
  RESEND_API_KEY: undefined,
  CONTACT_TO_EMAIL: undefined,
  CONTACT_DELIVERY_MODE: undefined,
} as const;

const dev = { nodeEnv: "development", vercelEnv: undefined };
const prod = { nodeEnv: "production", vercelEnv: undefined };
const vercelProd = { nodeEnv: "production", vercelEnv: "production" };
const vercelPreview = { nodeEnv: "production", vercelEnv: "preview" };

describe("resolveDeliveryMode", () => {
  it.each([
    ["key + recipient, dev", configured, dev, "resend"],
    ["key + recipient, production", configured, prod, "resend"],
    ["no key, next dev: automatic DEV mode", unconfigured, dev, "console"],
    ["no key, production: fails closed", unconfigured, prod, "unavailable"],
    ["no key, Vercel production: fails closed", unconfigured, vercelProd, "unavailable"],
    [
      "key but no recipient, production",
      { ...configured, CONTACT_TO_EMAIL: undefined },
      prod,
      "unavailable",
    ],
    [
      "explicit console, dev",
      { ...unconfigured, CONTACT_DELIVERY_MODE: "console" },
      dev,
      "console",
    ],
    [
      "explicit console, production build (e2e, local start)",
      { ...unconfigured, CONTACT_DELIVERY_MODE: "console" },
      prod,
      "console",
    ],
    [
      "explicit console is refused on Vercel preview (public URLs, logs)",
      { ...unconfigured, CONTACT_DELIVERY_MODE: "console" },
      vercelPreview,
      "unavailable",
    ],
    [
      "explicit console works in `vercel dev`",
      { ...unconfigured, CONTACT_DELIVERY_MODE: "console" },
      { nodeEnv: "development", vercelEnv: "development" },
      "console",
    ],
    [
      "explicit console is refused on Vercel production",
      { ...configured, CONTACT_DELIVERY_MODE: "console" },
      vercelProd,
      "unavailable",
    ],
    [
      "explicit resend without a key",
      { ...unconfigured, CONTACT_DELIVERY_MODE: "resend" },
      dev,
      "unavailable",
    ],
    [
      "explicit resend with a key",
      { ...configured, CONTACT_DELIVERY_MODE: "resend" },
      dev,
      "resend",
    ],
  ] as const)("%s", (_name, env, runtime, expected) => {
    expect(resolveDeliveryMode(env, runtime)).toBe(expected);
  });
});
