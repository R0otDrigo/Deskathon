import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@resvg/resvg-js"],
  // Las fuentes del render se leen con fs en tiempo de ejecución: hay que llevarlas a las funciones.
  outputFileTracingIncludes: { "/api/**/*": ["./assets/fonts/**/*"] },
  // El panel de Deska llama con Origin: null. Next responde solo el OPTIONS (204) de cada ruta; aquí van las cabeceras CORS.
  async headers() {
    const cors = [
      { key: "Access-Control-Allow-Origin", value: "*" },
      { key: "Access-Control-Allow-Methods", value: "GET, POST, OPTIONS" },
      { key: "Access-Control-Allow-Headers", value: "Content-Type" },
    ];
    return [{ source: "/api/peleas/:path*", headers: cors }];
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
