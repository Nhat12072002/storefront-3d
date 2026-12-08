import type { NextConfig } from "next";

/**
 * Baseline security headers for every response.
 * A Content-Security-Policy is intentionally left to the deployment layer: a strict CSP needs
 * per-request nonces, and three.js loaders need `worker-src blob:` + `'wasm-unsafe-eval'`.
 * See README → "Production hardening".
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Next.js 16.5 defaults from create-next-app — see docs/NEXT16-NOTES.md before touching these.
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    // `quality` values used by <Image>; anything else is coerced to the nearest entry.
    qualities: [60, 75, 90],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
