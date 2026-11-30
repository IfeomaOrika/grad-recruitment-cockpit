import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // better-sqlite3 is a native module. Keep it out of the bundler so it loads
  // from node_modules at runtime instead of being traced/inlined.
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
