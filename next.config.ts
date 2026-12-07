import type { NextConfig } from "next";

/**
 * Local development origin of the NestJS API.
 *
 * Server-side only (no NEXT_PUBLIC_ prefix): the browser always talks to the
 * Next.js origin under `/api/v1`, so the refresh cookie stays first-party and
 * no backend secret or internal host is exposed to client bundles.
 */
const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:3001";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiOrigin}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
