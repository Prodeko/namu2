/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially useful
 * for Docker builds.
 */
await import("./src/env/server.mjs");
await import("./src/env/client.mjs");

/** @type {import("next").NextConfig} */
const config = {
  // Emit .next/standalone with only the files the server needs, for a small image
  output: "standalone",
  // Keep `next dev` from writing an AGENTS.md into the repo
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "namukilke.blob.core.windows.net",
      },
    ],
  },
};

export default config;
