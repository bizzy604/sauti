import type { NextConfig } from "next";

// Platform admin console (F-20). Mock-first like services/web (06 compressed-delivery mode).
const nextConfig: NextConfig = {
  transpilePackages: ["@sauti/provisioning", "@sauti/ui", "@sauti/phone-ke"],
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
