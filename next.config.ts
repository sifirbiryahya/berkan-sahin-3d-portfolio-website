import { existsSync } from "node:fs";
import path from "node:path";

import type { NextConfig } from "next";

import { MUSIC } from "./src/config/audio";

const isProduction = process.env.NODE_ENV === "production";

/**
 * The Content-Security-Policy, enforced (docs/adr/0005).
 *
 * Next.js writes inline bootstrap scripts into every page, so `script-src` needs 'unsafe-inline'
 * unless a per-request nonce is used, and a nonce would make every page dynamic (no static
 * interior pages, no three.js isolation); the pages stay static and the trade-off is accepted.
 * 'unsafe-eval' is development only (React's debugging features and hot reload need it).
 * Zod's own `new Function` probe is switched off in `src/lib/zod.ts`, so production needs no eval.
 */
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProduction ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  // Post videos, their caption tracks and the background music are same-origin files.
  "media-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Content-Security-Policy", value: CSP },
  ...(isProduction
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains",
        },
      ]
    : []),
];

/** The music file is not always there (public/audio/LICENSES.md): the page has to know. */
const musicMissing = !existsSync(path.join(process.cwd(), "public", MUSIC.src));

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_MUSIC_MISSING: String(musicMissing) },
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      {
        // Scene textures never change between deploys without a new file; a week avoids
        // re-validating ~540 KB on every visit, and stale-while-revalidate covers updates.
        source: "/textures/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" },
        ],
      },
      {
        // The baked CC0 models (docs/adr/0021): small files that only change with a new bake, so the
        // same rule as the textures.
        source: "/models/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" },
        ],
      },
      {
        // Post videos (docs/adr/0018): megabytes each; a new video ships under a new file name.
        source: "/videos/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" },
        ],
      },
      {
        // The background music (docs/adr/0018): a few megabytes not worth fetching on every visit.
        source: "/audio/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" },
        ],
      },
    ];
  },
};

export default nextConfig;
