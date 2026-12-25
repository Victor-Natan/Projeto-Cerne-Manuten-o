import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ["192.168.15.137", "*.trycloudflare.com"],
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["exceljs", "pdfmake"],
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
