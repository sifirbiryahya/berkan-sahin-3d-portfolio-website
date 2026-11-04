import { describe, expect, it, vi } from "vitest";

/**
 * The real route module, wired to the real limiter and environment parsing. It runs the handler
 * through `POST` the way Next does.
 */
async function loadRoute() {
  vi.resetModules();
  return import("@/app/api/contact/route");
}

const valid = {
  name: "Ayşe Yılmaz",
  email: "ayse@example.com",
  subject: "genel",
  message: "Merhaba, nasılsınız bugün?",
};

function request(body: unknown = valid): Request {
  return new Request("http://localhost:3000/api/contact", {
    method: "POST",
    headers: { origin: "http://localhost:3000", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("app/api/contact/route", () => {
  it("exports POST and no other HTTP method (Next answers 405 for the rest)", async () => {
    const route = await loadRoute();

    expect(route.POST).toBeTypeOf("function");
    for (const method of ["GET", "PUT", "PATCH", "DELETE"]) {
      expect(route).not.toHaveProperty(method);
    }
    expect(route.runtime).toBe("nodejs");
  });

  it("reads the environment on each request: unconfigured production fails closed", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("CONTACT_DELIVERY_MODE", "");
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { POST } = await loadRoute();

    const response = await POST(request());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, code: "server" });
    errorLog.mockRestore();
    vi.unstubAllEnvs();
  });

  it("delivers in the explicit DEV mode", async () => {
    vi.stubEnv("CONTACT_DELIVERY_MODE", "console");
    vi.stubEnv("VERCEL_ENV", "");
    const warnLog = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { POST } = await loadRoute();

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(warnLog).toHaveBeenCalledTimes(1);
    warnLog.mockRestore();
    vi.unstubAllEnvs();
  });
});
