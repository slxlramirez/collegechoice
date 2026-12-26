import type { NextConfig } from "next";

// Every page in this app is private and per-user, so we use plain dynamic
// rendering instead of Cache Components / partial prerendering.
const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@electric-sql/pglite"],
  // the Inbox paste form takes award-letter PDFs (intake keeps up to 15 MB of attachments)
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
  // where Packets lived for its first day
  redirects: async () => [{ source: "/aid/packets/:path*", destination: "/aid/special-circumstances/packets/:path*", permanent: false }],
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
