import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CONTACT_ERRORS, CONTACT_LIMITS, DEFAULT_FROM_EMAIL } from "@/config/contact";
import { parseServerEnv, type ServerEnv } from "@/config/env.server";
import { createRateLimiter } from "@/lib/rateLimit";

import { createContactHandler } from "./handler";
import { contactResponseSchema } from "./response";

const ORIGIN = "https://berkan.example";
const URL_ = `${ORIGIN}/api/contact`;
const SECRET_KEY = "re_super_secret_key_123";

const valid = {
  name: "Ayşe Yılmaz",
  email: "ayse@example.com",
  subject: "is-birligi",
  message: "Merhaba, birlikte çalışmak isterim.",
  ref_code: "",
};

const resendEnv: ServerEnv = parseServerEnv({
  RESEND_API_KEY: SECRET_KEY,
  CONTACT_TO_EMAIL: "berkan@example.com",
});
const emptyEnv: ServerEnv = parseServerEnv({});

interface Setup {
  env?: () => ServerEnv;
  max?: number;
  /** Sends allowed across all clients. */
  globalMax?: number;
  vercelEnv?: string | undefined;
  nodeEnv?: string | undefined;
  fetchImpl?: typeof fetch;
}

function setup({
  env = () => resendEnv,
  max = 5,
  globalMax = 1000,
  vercelEnv,
  nodeEnv = "production",
  fetchImpl,
}: Setup = {}) {
  const fetchMock = vi.fn<typeof fetch>(
    fetchImpl ?? (async () => Response.json({ id: "email-id" }, { status: 200 })),
  );
  const handler = createContactHandler({
    limiter: createRateLimiter({ max, windowMs: 60_000, maxKeys: 100 }),
    globalLimiter: createRateLimiter({ max: globalMax, windowMs: 60_000, maxKeys: 1 }),
    getEnv: env,
    getRuntime: () => ({ nodeEnv, vercelEnv }),
    fetchImpl: fetchMock,
  });
  return { handler, fetchMock };
}

function post(body: unknown, headers: Record<string, string> = {}, raw?: string): Request {
  return new Request(URL_, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.7",
      ...headers,
    },
    body: raw ?? JSON.stringify(body),
  });
}

async function readJson(response: Response) {
  return contactResponseSchema.parse(await response.json());
}

let errorLog: ReturnType<typeof vi.spyOn>;
let warnLog: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
  warnLog = vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("successful delivery with Resend", () => {
  it("sends one mail through the Resend API and answers ok", async () => {
    const { handler, fetchMock } = setup();

    const response = await handler(post(valid));

    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({ ok: true });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ Authorization: `Bearer ${SECRET_KEY}` });
    const payload = JSON.parse(String(init?.body));
    expect(payload).toMatchObject({
      from: DEFAULT_FROM_EMAIL,
      to: ["berkan@example.com"],
      subject: "[İletişim] İş Birliği — Ayşe Yılmaz",
      reply_to: "ayse@example.com",
    });
    expect(payload.text).toContain("Merhaba, birlikte çalışmak isterim.");
  });

  it("never puts the API key in the response", async () => {
    const { handler } = setup();

    const response = await handler(post(valid));

    expect(JSON.stringify(await response.json())).not.toContain(SECRET_KEY);
    expect([...response.headers.values()].join(" ")).not.toContain(SECRET_KEY);
  });
});

describe("provider failures", () => {
  it.each([
    [
      "a 4xx answer",
      async () =>
        Response.json({ name: "validation_error", message: "secret detail" }, { status: 422 }),
    ],
    ["a 5xx answer", async () => new Response("boom", { status: 500 })],
    ["a network error", async () => Promise.reject(new TypeError("fetch failed: ECONNREFUSED"))],
    ["a timeout", async () => Promise.reject(new DOMException("timed out", "TimeoutError"))],
  ])("answers a generic 502 on %s and leaks nothing", async (_name, fetchImpl) => {
    const { handler } = setup({ fetchImpl });

    const response = await handler(post(valid));
    const text = await response.text();

    expect(response.status).toBe(502);
    expect(JSON.parse(text)).toEqual({ ok: false, code: "server" });
    expect(text).not.toMatch(/resend|secret|ECONNREFUSED|re_/i);
    expect(errorLog).toHaveBeenCalled();
  });

  it("logs neither the visitor's data nor the key", async () => {
    const { handler } = setup({ fetchImpl: async () => new Response("boom", { status: 500 }) });

    await handler(post(valid));

    const logged = JSON.stringify([...errorLog.mock.calls, ...warnLog.mock.calls]);
    expect(logged).not.toContain(SECRET_KEY);
    expect(logged).not.toContain(valid.email);
    expect(logged).not.toContain(valid.message);
  });
});

describe("DEV (console) delivery", () => {
  it("logs the message instead of mailing when CONTACT_DELIVERY_MODE=console", async () => {
    const { handler, fetchMock } = setup({
      env: () => parseServerEnv({ CONTACT_DELIVERY_MODE: "console" }),
    });

    const response = await handler(post(valid));

    expect(response.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnLog).toHaveBeenCalledTimes(1);
    expect(String(warnLog.mock.calls[0]?.[0])).toContain("[contact:dev]");
    expect(String(warnLog.mock.calls[0]?.[0])).toContain(valid.message);
  });

  it("uses DEV mode automatically in next dev when no key is set", async () => {
    const { handler, fetchMock } = setup({ env: () => emptyEnv, nodeEnv: "development" });

    expect((await handler(post(valid))).status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("configuration problems", () => {
  it("fails closed with a generic 503 in production without a key", async () => {
    const { handler, fetchMock } = setup({ env: () => emptyEnv });

    const response = await handler(post(valid));

    expect(response.status).toBe(503);
    expect(await readJson(response)).toEqual({ ok: false, code: "server" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnLog).not.toHaveBeenCalled();
  });

  it("refuses the console mode on Vercel production", async () => {
    const { handler } = setup({
      env: () => parseServerEnv({ CONTACT_DELIVERY_MODE: "console" }),
      vercelEnv: "production",
    });

    expect((await handler(post(valid))).status).toBe(503);
    expect(warnLog).not.toHaveBeenCalled();
  });

  it("answers 503 when the environment is invalid, without echoing its values", async () => {
    const { handler } = setup({
      env: () => parseServerEnv({ RESEND_API_KEY: "wrong-prefix-value" }),
    });

    const response = await handler(post(valid));

    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("wrong-prefix-value");
    expect(String(errorLog.mock.calls[0]?.[0])).toContain("RESEND_API_KEY");
    expect(String(errorLog.mock.calls[0]?.[0])).not.toContain("wrong-prefix-value");
  });
});

describe("validation", () => {
  it("answers 422 with field errors and sends nothing", async () => {
    const { handler, fetchMock } = setup();

    const response = await handler(post({ ...valid, name: "", email: "yanlis", message: "kısa" }));

    expect(response.status).toBe(422);
    expect(await readJson(response)).toEqual({
      ok: false,
      code: "validation",
      fieldErrors: {
        name: CONTACT_ERRORS.nameRequired,
        email: CONTACT_ERRORS.emailInvalid,
        message: CONTACT_ERRORS.messageShort,
      },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects header injection attempts", async () => {
    const { handler, fetchMock } = setup();

    const response = await handler(
      post({ ...valid, name: "Ayşe\r\nBcc: kurban@example.com", email: "a@b.co\r\nBcc: x@y.co" }),
    );

    expect(response.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 400 for invalid JSON and for a JSON value that is not an object", async () => {
    const { handler } = setup();

    expect((await handler(post(null, {}, "{not json"))).status).toBe(400);
    expect((await handler(post("just a string"))).status).toBe(422);
    expect((await handler(post(null, {}, "null"))).status).toBe(422);
  });
});

describe("honeypot", () => {
  it("pretends success and sends nothing when the hidden field is filled", async () => {
    const { handler, fetchMock } = setup();

    const response = await handler(post({ ...valid, ref_code: "https://spam.example" }));

    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnLog).not.toHaveBeenCalled();
  });

  it("still delivers when the hidden field is blank or absent", async () => {
    const { handler, fetchMock } = setup();
    const { name, email, subject, message } = valid;

    await handler(post({ ...valid, ref_code: "   " }));
    await handler(post({ name, email, subject, message }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("request checks", () => {
  it("refuses a missing or foreign Origin with 403", async () => {
    const { handler, fetchMock } = setup();

    expect((await handler(post(valid, { origin: "https://evil.example" }))).status).toBe(403);
    const withoutOrigin = new Request(URL_, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(valid),
    });
    expect((await handler(withoutOrigin)).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses anything but JSON with 415", async () => {
    const { handler } = setup();

    for (const type of ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data"]) {
      expect((await handler(post(valid, { "content-type": type }))).status).toBe(415);
    }
  });

  it("refuses a body larger than the limit with 413 (declared and streamed)", async () => {
    const { handler, fetchMock } = setup();
    const huge = JSON.stringify({ ...valid, message: "a".repeat(CONTACT_LIMITS.bodyMaxBytes) });

    const declared = await handler(post(null, { "content-length": String(huge.length) }, huge));
    expect(declared.status).toBe(413);

    // No Content-Length header: the stream itself is cut off.
    const streamed = new Request(URL_, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json" },
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(huge));
          controller.close();
        },
      }),
      // @ts-expect-error `duplex` is required by Node for stream bodies but missing from the DOM types.
      duplex: "half",
    });
    expect((await handler(streamed)).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("rate limit", () => {
  it("answers 429 with Retry-After after the limit, per client address", async () => {
    const { handler, fetchMock } = setup({ max: 2 });

    expect((await handler(post(valid))).status).toBe(200);
    expect((await handler(post(valid))).status).toBe(200);
    const blocked = await handler(post(valid));

    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await readJson(blocked)).toEqual({ ok: false, code: "rate_limited" });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const otherClient = await handler(post(valid, { "x-forwarded-for": "198.51.100.9" }));
    expect(otherClient.status).toBe(200);
  });

  it("caps the e-mails sent across all clients, even when each uses a new address", async () => {
    const { handler, fetchMock } = setup({ globalMax: 2 });

    for (const ip of ["203.0.113.1", "203.0.113.2"]) {
      expect((await handler(post(valid, { "x-forwarded-for": ip }))).status).toBe(200);
    }
    const blocked = await handler(post(valid, { "x-forwarded-for": "203.0.113.3" }));

    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await readJson(blocked)).toEqual({ ok: false, code: "rate_limited" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not count invalid requests or bot hits against the global send cap", async () => {
    const { handler, fetchMock } = setup({ globalMax: 1 });

    await handler(post({}));
    await handler(post({ ...valid, ref_code: "spam" }));

    expect((await handler(post(valid, { "x-forwarded-for": "203.0.113.9" }))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("counts invalid requests too, so guessing cannot be free", async () => {
    const { handler } = setup({ max: 2 });

    await handler(post({}));
    await handler(post({}));

    expect((await handler(post(valid))).status).toBe(429);
  });

  it("does not count requests that fail the origin check", async () => {
    const { handler } = setup({ max: 1 });

    await handler(post(valid, { origin: "https://evil.example" }));

    expect((await handler(post(valid))).status).toBe(200);
  });
});
