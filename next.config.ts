import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@resvg/resvg-js"],
  // Las fuentes del render se leen con fs en tiempo de ejecución: hay que llevarlas a las funciones.
  outputFileTracingIncludes: { "/api/**/*": ["./assets/fonts/**/*"] },
  // El panel de Deska llama con Origin: null; manda el POST como text/plain para evitar preflight.
  async headers() {
    return [{ source: "/api/peleas/:path*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] }];
  },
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
