import type { NextConfig } from "next";

// The model server: on the laptop it runs on port 8000. /api/... on this site is passed to it, rooms included,
// so a phone only needs this site's https address. Set DFD_SERVER to use another server.
const modelServer = process.env.DFD_SERVER ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  transpilePackages: ["@dfd/contract", "@dfd/engine"],
  // Lets two copies of the site run side by side while testing (NEXT_DIST_DIR=.next-a next dev -p 3101).
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  // The photo model runs threaded WASM, which needs these two headers (docs/ENGINE.md, "Response headers").
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        ],
      },
    ];
  },
  // The /api pass-through gives up after 30 seconds by default. "Check what was said" can take about a minute.
  experimental: { proxyTimeout: 120_000 },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${modelServer}/:path*` }];
  },
};

export default nextConfig;
