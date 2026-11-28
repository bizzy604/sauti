import type { NextConfig } from "next";

// Workspace pages are client-rendered with in-process mocks (06 compressed-delivery mode),
// so Cache Components / partial prefetching are off until the real API lands.
const nextConfig: NextConfig = {
  transpilePackages: ["@sauti/sms-codec", "@sauti/phone-ke", "@sauti/rbac", "@sauti/ui", "@sauti/provisioning"],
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
