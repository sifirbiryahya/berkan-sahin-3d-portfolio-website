const MS_PER_SECOND = 1000;
const MAX_IP_LENGTH = 64;
const UNKNOWN_CLIENT = "unknown";

export interface RateLimitResult {
  allowed: boolean;
  /** When blocked: whole seconds until the next request would be allowed (at least 1). */
  retryAfterSeconds: number;
}

export interface RateLimiter {
  /** Counts one request for `key` and says whether it may proceed. */
  check(key: string): RateLimitResult;
  /** How many keys are remembered right now. */
  trackedKeys(): number;
}

export interface RateLimiterOptions {
  /** Requests allowed per window and key. */
  max: number;
  windowMs: number;
  /** Upper bound on tracked keys; the least recently seen keys are dropped beyond it. */
  maxKeys: number;
  /** Clock, injectable for tests. */
  now?: () => number;
}

/**
 * Sliding-window limiter held in memory. Simple and dependency-free, but state is per server
 * instance and lost on restart: on serverless hosting it is a best-effort brake against abuse, not
 * a hard guarantee. It sits behind the `RateLimiter` interface so a shared store (Upstash,
 * Vercel's firewall rules) can replace it later without touching the handler.
 */
export function createRateLimiter({
  max,
  windowMs,
  maxKeys,
  now = Date.now,
}: RateLimiterOptions): RateLimiter {
  /** Request times per key. Map order is least → most recently seen. */
  const hits = new Map<string, number[]>();

  /**
   * Removes keys with no request inside the window, on every check and once a window while any are
   * left: the keys are visitors' addresses, kept no longer than needed (the privacy page says so),
   * also when no other request comes. At most `maxKeys` steps.
   */
  function dropExpired(time: number) {
    for (const [key, times] of hits) {
      const last = times[times.length - 1];
      if (last === undefined || last <= time - windowMs) hits.delete(key);
    }
  }

  let sweeping = false;
  function sweepLater() {
    if (sweeping) return;
    sweeping = true;
    const timer: unknown = setTimeout(() => {
      sweeping = false;
      dropExpired(now());
      if (hits.size > 0) sweepLater();
    }, windowMs);
    // Node: the timer does not keep the process alive.
    if (timer instanceof Object && "unref" in timer && typeof timer.unref === "function") {
      timer.unref();
    }
  }

  return {
    check(key) {
      const time = now();
      dropExpired(time);
      sweepLater();
      const recent = (hits.get(key) ?? []).filter((at) => at > time - windowMs);

      // Re-insert so the key becomes the most recently seen one.
      hits.delete(key);

      if (recent.length >= max) {
        hits.set(key, recent);
        const oldest = recent[0] ?? time;
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((oldest + windowMs - time) / MS_PER_SECOND),
        );
        return { allowed: false, retryAfterSeconds };
      }

      recent.push(time);
      hits.set(key, recent);

      for (const oldestKey of hits.keys()) {
        if (hits.size <= maxKeys) break;
        hits.delete(oldestKey);
      }

      return { allowed: true, retryAfterSeconds: 0 };
    },
    trackedKeys: () => hits.size,
  };
}

/**
 * The visitor's address as the hosting proxy reports it. On Vercel `x-vercel-forwarded-for` is set
 * by the platform and cannot be spoofed, so it wins; then `x-real-ip`, then the first
 * `x-forwarded-for` entry. Behind a proxy that does not overwrite these a client could spoof them,
 * so treat the per-address limit as abuse reduction, not authentication (the global send limit
 * covers that case). Falls back to one shared bucket.
 */
export function getClientIp(headers: Headers): string {
  const candidate =
    headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return candidate && candidate.length <= MAX_IP_LENGTH ? candidate : UNKNOWN_CLIENT;
}
