import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@resvg/resvg-js"],
  // Las fuentes del render se leen con fs en tiempo de ejecución: hay que llevarlas a las funciones.
  outputFileTracingIncludes: { "/api/**/*": ["./assets/fonts/**/*"] },
  cacheComponents: true,
  partialPrefetching: true,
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
