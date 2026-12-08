import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    authInterrupts: true,
  },
  serverExternalPackages: ["@react-pdf/renderer"],
  // El logo se lee con fs al generar los PDF: hay que incluirlo en las funciones de Vercel.
  outputFileTracingIncludes: {
    "/facturas/[id]/pdf": ["./public/logo-cleanerfumi.png"],
    "/reportes/[id]/pdf": ["./public/logo-cleanerfumi.png"],
  },
};

export default nextConfig;
