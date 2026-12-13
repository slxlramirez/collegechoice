import type { NextConfig } from "next";

// Every page in this app is private and per-user, so we use plain dynamic
// rendering instead of Cache Components / partial prerendering.
const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@electric-sql/pglite"],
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
