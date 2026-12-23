import { afterEach, describe, expect, it, vi } from "vitest";

import { createRateLimiter, getClientIp } from "./rateLimit";

const WINDOW = 10_000;

function setup(overrides: { max?: number; maxKeys?: number } = {}) {
  let time = 1_000_000;
  const limiter = createRateLimiter({
    max: overrides.max ?? 3,
    windowMs: WINDOW,
    maxKeys: overrides.maxKeys ?? 100,
    now: () => time,
  });
  return {
    limiter,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("createRateLimiter", () => {
  it("forgets the addresses after the window, also when no other request comes", () => {
    vi.useFakeTimers();
    const limiter = createRateLimiter({ max: 3, windowMs: WINDOW, maxKeys: 100 });
    limiter.check("a");
    vi.advanceTimersByTime(WINDOW / 2);
    limiter.check("b");
    expect(limiter.trackedKeys()).toBe(2);
    vi.advanceTimersByTime(WINDOW * 2);
    expect(limiter.trackedKeys()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("allows up to `max` requests per window, then blocks", () => {
    const { limiter } = setup();

    expect(limiter.check("a").allowed).toBe(true);
    expect(limiter.check("a").allowed).toBe(true);
    expect(limiter.check("a").allowed).toBe(true);
    expect(limiter.check("a").allowed).toBe(false);
  });

  it("tells how long to wait", () => {
    const { limiter, advance } = setup({ max: 1 });
    limiter.check("a");
    advance(4_000);

    expect(limiter.check("a")).toEqual({ allowed: false, retryAfterSeconds: 6 });
  });

  it("rounds the wait up and never reports less than a second", () => {
    const { limiter, advance } = setup({ max: 1 });
    limiter.check("a");
    advance(WINDOW - 1);

    expect(limiter.check("a").retryAfterSeconds).toBe(1);
  });

  it("allows again once the window has slid past the old requests", () => {
    const { limiter, advance } = setup({ max: 2 });
    limiter.check("a");
    advance(6_000);
    limiter.check("a");
    expect(limiter.check("a").allowed).toBe(false);

    advance(4_001);
    expect(limiter.check("a").allowed).toBe(true);
    expect(limiter.check("a").allowed).toBe(false);
  });

  it("does not extend the block when a blocked client keeps trying", () => {
    const { limiter, advance } = setup({ max: 1 });
    limiter.check("a");
    for (let attempt = 0; attempt < 5; attempt += 1) {
      advance(1_000);
      expect(limiter.check("a").allowed).toBe(false);
    }

    advance(WINDOW);
    expect(limiter.check("a").allowed).toBe(true);
  });

  it("counts each key separately", () => {
    const { limiter } = setup({ max: 1 });

    expect(limiter.check("a").allowed).toBe(true);
    expect(limiter.check("b").allowed).toBe(true);
    expect(limiter.check("a").allowed).toBe(false);
  });

  it("forgets the least recently seen keys beyond maxKeys", () => {
    const { limiter } = setup({ max: 1, maxKeys: 2 });
    limiter.check("a");
    limiter.check("b");
    limiter.check("c");

    // "a" was dropped to make room, so it starts from zero again; "c" is still limited.
    expect(limiter.check("a").allowed).toBe(true);
    expect(limiter.check("c").allowed).toBe(false);
  });

  it("forgets an expired key at the next request, also when it is far from full", () => {
    const { limiter, advance } = setup();
    limiter.check("old");
    advance(WINDOW + 1);
    limiter.check("b");
    expect(limiter.trackedKeys()).toBe(1);
  });

  it("drops expired keys first when it is full", () => {
    const { limiter, advance } = setup({ max: 1, maxKeys: 2 });
    limiter.check("old");
    advance(WINDOW + 1);
    limiter.check("b");
    limiter.check("c");

    expect(limiter.check("b").allowed).toBe(false);
    expect(limiter.check("c").allowed).toBe(false);
  });
});

describe("getClientIp", () => {
  it("uses the first x-forwarded-for address", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" });

    expect(getClientIp(headers)).toBe("203.0.113.7");
  });

  it("prefers the platform-set address over a client-supplied x-forwarded-for", () => {
    const headers = new Headers({
      "x-vercel-forwarded-for": "203.0.113.50",
      "x-forwarded-for": "6.6.6.6, 203.0.113.50",
      "x-real-ip": "203.0.113.50",
    });

    expect(getClientIp(headers)).toBe("203.0.113.50");
    expect(getClientIp(new Headers({ "x-real-ip": "1.1.1.1", "x-forwarded-for": "6.6.6.6" }))).toBe(
      "1.1.1.1",
    );
  });

  it("falls back to x-real-ip, then to one shared bucket", () => {
    expect(getClientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(getClientIp(new Headers())).toBe("unknown");
  });

  it("ignores absurdly long values", () => {
    expect(getClientIp(new Headers({ "x-forwarded-for": "9".repeat(200) }))).toBe("unknown");
  });
});
