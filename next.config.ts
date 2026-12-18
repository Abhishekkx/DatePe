import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

// Photos can only go to our own API. This also stops the face library phoning home.
const connectSrc = `connect-src 'self' blob: data: https://storage.googleapis.com${dev ? " ws:" : ""}`;

const config: NextConfig = {
  poweredByHeader: false,
  // Stops `next dev` from writing an AGENTS.md into the repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: `${connectSrc}; frame-ancestors 'none'` },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        source: "/mediapipe/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800" }],
      },
    ];
  },
};

export default config;
